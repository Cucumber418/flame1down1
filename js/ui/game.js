/* ==========================================================
 * 账号与主线
 * 创建账号、精灵背包/仓库、黄冈秘鉴、星际探索剧情、商城、茶室、任务
 * ========================================================== */

/* ============ 账号系统：创建账号、初始精灵、精灵背包（配队）、精灵仓库、星际探索 ============ */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var H = window.HSUI, esc = H.esc, tchip = H.tchip, tchips = H.tchips, atkTip = H.atkTip;
  var KEY = 'hs-account-v1', PKEY = 'hs-page';
  var STARTERS = ['leaf', 'squid', 'shroom'], START_LV = 5, NAME_MAX = 20, TEAM_N = 3, TEAM_SIZE = 5;   // TEAM_N：免费的配队数（2026-10-27：2 → 3；第 4 ~ 10 个用能量解锁，见 TX.D.TEAM_PRICE）
  function tName(i) { var n = typeof acc !== 'undefined' && acc && acc.tNames && acc.tNames[i]; return n ? String(n) : TEAM_NAME0[i]; }   // 配队可以改名（2026-11-02，存在 acc.tNames）
  var TEAM_NAME0 = ['配队一', '配队二', '配队三', '配队四', '配队五', '配队六', '配队七', '配队八', '配队九', '配队十'];
  var NAT_KEYS = Object.keys(NATURES), STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  var BASE_NAME = { hp: '体力', atk: '物攻', def: '物防', spa: '特攻', spd: '特防', spe: '速度' };
  var STAGE = ['一阶', '二阶', '最终形态'];
  var acc = null, page = 'log';
  // 进账申报的缓冲区（见下面的 earn）。要放在最前面：读存档时的修复代码就会用到
  var claimBuf = [], WALLET_KEYS = ['exp', 'energy', 'tokens', 'twTok', 'merit', 'meritXp'];
  var ui = { sel: null, pick: -1, ob: { step: 1, name: '', starter: null }, f: { type: '', min: 1, max: 100, sort: 'lvd' }, resetArmed: 0, welcome: false };

  /* ---------- 存档 ---------- */
  function valid(a) { return a && typeof a.name === 'string' && Array.isArray(a.mons) && Array.isArray(a.teams); }
  // 隐藏技能只能用道具解锁的种族（2026-10-18，说明见 avail 上方）；读存档时就要用到，所以放在最前面
  var HL_GATED = ACC.HL_GATED;   // 名单在 js/engine/acc.js
  window.HL_GATED = HL_GATED;   // battle.js 里用来跳过战斗中领悟
  try { var raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (valid(raw)) acc = raw; } catch (e) {}
  try { var pg = localStorage.getItem(PKEY); if (pg) page = pg; } catch (e) {}
  if (acc) {   // 清理坏数据
    acc.mons = acc.mons.filter(function (m) { return SPMAP[m.sid]; });
    while (acc.teams.length < TEAM_N + (acc.teamX | 0)) acc.teams.push([]);
    acc.teams = acc.teams.slice(0, Math.max(TEAM_N + (acc.teamX | 0), 2)).map(function (t) { return t.filter(function (u, i) { return mon(u) && t.indexOf(u) === i; }).slice(0, TEAM_SIZE); });
    if (!(acc.active >= 0 && acc.active < acc.teams.length)) acc.active = 0;
    if (acc.introDone == null) acc.introDone = acc.mons.length > 0;   // 旧存档：已有精灵视为看过序章
    if (acc.starter && !acc.rival) acc.rival = rivalOf(acc.starter);
    // 2026-10-24：道具解锁的隐藏技能改成按个体记（m.hl），不再整个种族共用。
    // 以前按种族解锁过的：只保留给当时用道具的那一只——记录里没有是哪一只，就给装备着这个技能的；都没装备，给这一族等级最高的那只。
    // 叶子喵、火鸡、幽灵鱼一系改成道具解锁：以前已经学会（LV50 习得 / 战斗中领悟）的都保留。
    if (!(acc.hlV >= 3) && acc.hlV >= 1) {
      acc.mons.forEach(function (m) {
        if (!SPMAP[m.sid] || ['leafcat', 'turkey', 'hauris'].indexOf(m.sid) < 0) return;
        if (!Array.isArray(m.hl)) m.hl = [];
        SPMAP[m.sid].hidden.forEach(function (n) { if (hidOk(m.lv, m.hl, n) && m.hl.indexOf(n) < 0) m.hl.push(n); });
      });
      if (acc.hlSp) Object.keys(acc.hlSp).forEach(function (sid) {
        var own = acc.mons.filter(function (m) { return m.sid === sid; }); if (!own.length) return;
        (acc.hlSp[sid] || []).map(moveName).forEach(function (n) {
          var eq = own.filter(function (m) { return (m.moves || []).map(moveName).indexOf(n) >= 0; });
          if (!eq.length) eq = [own.slice().sort(function (a, b) { return b.lv - a.lv; })[0]];
          eq.forEach(function (m) { if (!Array.isArray(m.hl)) m.hl = []; if (m.hl.indexOf(n) < 0) m.hl.push(n); });
        });
      });
      acc.hlSpOld = acc.hlSp || null; delete acc.hlSp; acc.hlV = Math.max(acc.hlV || 0, 3);
    }
    ACC.migrateExp(acc);
    acc.mons.forEach(function (m) {
      if (!m.nat || !(m.nat in NATURES)) m.nat = NAT_KEYS[Math.floor(Math.random() * NAT_KEYS.length)];
      if (!m.ev) m.ev = {}; if (!(m.evFree >= 0)) m.evFree = 0;
      if (!ivOk(m.iv)) m.iv = randIv();   // 天赋系统上线前的精灵：补一套随机天赋
      if (!(m.exp >= expAt(m.lv))) m.exp = expAt(m.lv);
      if (m.fs != null && !Array.isArray(m.fu)) m.fu = [m.fs | 0];   // 形态切换装置改成永久解锁之前切换过的，算作已经解锁
      // 隐藏技能改为战斗中领悟：旧存档里已经装备着的隐藏技能视为已领悟
      if (Array.isArray(m.moves)) m.moves = m.moves.map(moveName).filter(function (n, i, a) { return a.indexOf(n) === i; });   // 改过名字的技能换成新名字（合并后去重）
      if (Array.isArray(m.hl)) m.hl = m.hl.map(moveName);
      if (!Array.isArray(m.hl)) m.hl = (m.moves || []).filter(function (n) { return M[n] && M[n].hidden && LEARN[n]; });
      if (!(acc.hlV >= 1) && HL_GATED[m.sid] && m.sid !== 'moon' && m.sid !== 'bone' && m.sid !== 'siren' && m.hl.length) { acc.hlReset = (acc.hlReset || 0) + m.hl.length; m.hl = []; }   // 2026-10-18：改成道具解锁，以前领悟的要重新学
      if ((m.sid === 'moon' || m.sid === 'bone' || m.sid === 'siren') && m.hl.length) {   // 小月亮、骨刃、塞壬也改成道具解锁，但以前领悟过的保留：并进这一族共用的解锁表
        if (!acc.hlSp) acc.hlSp = {}; if (!acc.hlSp[m.sid]) acc.hlSp[m.sid] = [];
        m.hl.forEach(function (n) { if (acc.hlSp[m.sid].indexOf(n) < 0) acc.hlSp[m.sid].push(n); });
      }
      var a = avail(m.sid, m.lv, m.hl); m.moves = (m.moves || []).filter(function (n) { return a.indexOf(n) >= 0; });
      if (!m.moves.length) m.moves = defaultMoves(m.sid, m.lv, m.hl);
    });
    if (acc.hlSp) Object.keys(acc.hlSp).forEach(function (k) { if (Array.isArray(acc.hlSp[k])) acc.hlSp[k] = acc.hlSp[k].map(moveName).filter(function (n, i, a) { return a.indexOf(n) === i; }); });   // 改过名字的隐藏技能（高温禁锢 → 余烬涅槃）
    acc.hlV = Math.max(acc.hlV || 0, 2);
    if (!(acc.exp >= 0)) acc.exp = 0; if (!(acc.energy >= 0)) acc.energy = 0;
    if (!acc.items || typeof acc.items !== 'object') acc.items = {};
    if (!(window.CLOUD && CLOUD.user()) && GROW.retireHomeDevice(acc, Date.now())) save();
  }
  if (window.HSACQUIRE) HSACQUIRE.seed(acc);
  // 本地测试：用 ?test=tea 打开时，改用测试账号「测试」，并把「陆羽茶室」标成已读完。原来的存档留在 hs-account-v1-user，用 ?test=restore 换回来。
  function localHost() { return location.protocol === 'file:' || location.hostname === '127.0.0.1' || location.hostname === 'localhost'; }
  function localFlag(name) { return new RegExp('(?:^|[?&])' + name + '(?:&|$)').test(location.search); }
  if (localHost() && localFlag('test=restore')) {
    try { var bakAcc = localStorage.getItem(KEY + '-user'); if (bakAcc) localStorage.setItem(KEY, bakAcc); } catch (e) {}
    location.replace(location.pathname + location.hash);
    return;
  } else if (localHost() && localFlag('test=tea')) {
    var teaWas = !!(acc && acc.story && acc.story.tea && acc.story.tea.done && acc.name === '测试');
    try {
      if ((!acc || acc.name !== '测试') && localStorage.getItem(KEY) && !localStorage.getItem(KEY + '-user')) localStorage.setItem(KEY + '-user', localStorage.getItem(KEY));
    } catch (e) {}
    if (!acc || acc.name !== '测试') acc = { v: 1, name: '测试', created: Date.now(), starter: 'leaf', rival: null, next: 1, mons: [], teams: [[], []], active: 0, introDone: true, story: {}, exp: 5000, energy: 20000, items: { cap1: 5, pot200: 5 } };
    if (!acc.story) acc.story = {};
    ['school', 'river', 'jiuquan', 'board', 'flora1', 'tea'].forEach(function (id) {
      var p = acc.story[id] || (acc.story[id] = {});
      p.done = true; p.rewarded = true; if (p.at == null) p.at = 99;
    });
    acc.introDone = true;
    if (!(acc.energy >= 20000)) acc.energy = 20000;
    if (!acc.items) acc.items = {};
    // 只补一次。星砂够做约 50 个加强装置，圣晶石够做 1 个华为装置，药草够做 100 瓶 200hp药水。
    if (acc.testKit !== 2) {
      var testStock = {
        cap1: 10, cap2: 10, cap3: 1, pot100: 10, pot200: 10,
        evAny: 5, evTagore: 5, natTagore: 5, trans: 1, helmet: 1, rename: 3,
        g_sand: 96, g_core: 4, s_herb: 4, c_herb: 200
      };
      Object.keys(testStock).forEach(function (k) { if (!(acc.items[k] >= testStock[k])) acc.items[k] = testStock[k]; });
      if (!(acc.exp >= 20000)) acc.exp = 20000;
      if (!(acc.energy >= 50000)) acc.energy = 50000;
      acc.testKit = 2;
    }
    if (!acc.mons.length) { var tm = newMon('leaf', 20); acc.starter = 'leaf'; acc.rival = rivalOf('leaf'); acc.teams[0] = [tm.u]; }
    if (!teaWas) page = 'explore';
    save(); savePage();
  }
  // 旧的六种采集物、三种种子并进星砂、圣晶石和药草。已经种下的旧种子在打开种植园时清掉。
  var matsBusy = false;
  function migrateMats() {   // 旧的六种采集物、三种种子并进星砂、圣晶石和药草（交易 fix，js/engine/award.js）
    if (!acc || !acc.items || acc.matsV === 1 || matsBusy || !ready()) return;
    matsBusy = true; setTimeout(function () { txRun('fix', { k: 'mats' }, function () { matsBusy = false; }, function () { matsBusy = false; }); }, 0);
  }
  function ready() { return !!(acc && acc.introDone); }
  function save() {
    if (acc && acc.introDone && typeof QST !== 'undefined' && !srvMode()) QST.syncPath(acc);
    if (claimBuf.length) { if (window.CLOUD && CLOUD.claim) CLOUD.claim(claimBuf); claimBuf = []; }   // 进账申报和存档一起交给 cloud.js 上传
    try { localStorage.setItem(KEY, JSON.stringify(acc)); } catch (e) {}
    if (window.HSACQUIRE) HSACQUIRE.observe(acc);
    igSoon();
  }
  /* ---------- 进账申报（2026-10-24）----------
   * 所有让经验背包、能量、竞技代币、先驱代币、功勋、道具变多的地方都要用 earn(来源, 编号, { exp, energy, tokens, twTok, merit, meritXp, items: { 道具: 数量 } })。
   * earn 先在本机加上，再记一条申报；下次 save() 时申报随存档一起上传。服务器按来源记账：一次性的来源（剧情、邮件、任务、首通……）
   * 同一个编号只认一次；上传的存档里比服务器账上多出来、又没有申报的数值不认。来源列表见 server/claims.js 的 SRC，新增来源要两边一起加。
   * 花掉、用掉（数值变少）不用申报。 */
  function earn(src, id, d) {
    if (!acc || !d) return;
    var c = {}, any = false, it = {};
    WALLET_KEYS.forEach(function (k) { var v = +d[k]; if (v > 0 && isFinite(v)) { c[k] = v; any = true; } });
    if (d.items) for (var k in d.items) { var n = +d.items[k]; if (n > 0 && isFinite(n)) { it[k] = n; any = true; } }
    if (!any) return;
    if (c.exp) acc.exp = (acc.exp || 0) + c.exp;
    if (c.energy) acc.energy = (acc.energy || 0) + c.energy;
    if (c.tokens) acc.tokens = (acc.tokens || 0) + c.tokens;
    if (c.twTok) { var TW = twRec(); TW.tok = (TW.tok || 0) + c.twTok; }
    if (c.merit) acc.merit = (acc.merit || 0) + c.merit;
    if (c.meritXp) acc.meritXp = (acc.meritXp || 0) + c.meritXp;
    if (Object.keys(it).length) { if (!acc.items) acc.items = {}; for (var k2 in it) acc.items[k2] = (acc.items[k2] || 0) + it[k2]; c.items = it; }
    claimBuf.push({ c: Date.now().toString(36) + Math.random().toString(36).slice(2, 10), s: src, i: id == null ? '' : String(id), d: c });
  }
  /* ---------- 交易（2026-10-24）：商城、代币商店、温泉、茶室扩容、矿石换能量、明明代币抽奖都先交给服务器结算 ----------
   * 规则和价格在 js/engine/tx.js。服务器结算成功后，本机用服务器给的随机数和时间再算一遍（结果和服务器一样），然后 done(结果)。
   * 本地双击打开（没有服务器）时直接在本机结算。 */
  var txBusy = false;
  // 一次只结算一笔；上一笔还没结束时排队（最多 20 笔），结束后依次结算
  var txQ = [];
  function txNext() { if (!txBusy && txQ.length) { var q = txQ.shift(); txRun(q[0], q[1], q[2], q[3]); } }
  function txRun(op, args, done, fail) {
    if (txBusy) { if (txQ.length < 20) txQ.push([op, args, done, fail]); else if (fail) fail(''); return; } txBusy = true;
    var C = window.CLOUD, p = C && C.tx ? C.tx(op, args) : Promise.resolve({ local: true });
    p.then(function (r) {
      txBusy = false; setTimeout(txNext, 0);
      if (!r.local && !r.ok) { if (fail) fail(r.err || '没能完成'); else if (r.err) toast(r.err); return; }
      var data = questRankData();
      var user = C && C.user ? C.user() : null;
      var ext = r.ext || {}, fetch = function (k) { return r.local ? null : ext[k] === undefined ? null : ext[k]; };   // 服务器查到的资料（助战次数、大乱斗结果等）
      if ('farmBefore' in ext) {
        if (ext.farmBefore) acc.farm = ext.farmBefore; else delete acc.farm;
      }
      if ('forgeBefore' in ext) {
        if (ext.forgeBefore) acc.forge = ext.forgeBefore; else delete acc.forge;
      }
      if (ext.homeMonsBefore) {
        if (!acc.home) acc.home = { name:'陆羽茶室' };
        acc.home.mons = ext.homeMonsBefore;
      }
      if (ext.vocabularyBefore) {
        if (ext.vocabularyBefore.ratings) acc.vocabulary = ext.vocabularyBefore.ratings;
        else delete acc.vocabulary;
        acc.exp = ext.vocabularyBefore.exp;
        if (ext.vocabularyBefore.coins) {
          if (!acc.items) acc.items = {};
          acc.items.vocabCoin = ext.vocabularyBefore.coins;
        } else if (acc.items) delete acc.items.vocabCoin;
      }
      var res = TX.run(acc, op, args, r.local ? { now: Date.now(), rand: Math.random, data: data, user: user, fetch: fetch } : { now: r.now, rand: TX.replay(r.rolls), data: data, user: user, fetch: fetch });
      if (!res.ok) {
        if (r.local) { if (fail) fail(res.err); else toast(res.err); return; }
        // 服务器结算成功、本机却算不出来：本机存档和服务器对不上，以服务器为准
        if (C.resync) C.resync('本机的进度和服务器对不上，已切换成服务器上的进度。');
        if (fail) fail('');
        return;
      }
      save(); done(res);
    }, function () { txBusy = false; setTimeout(txNext, 0); if (fail) fail('连不上服务器，请稍后再试。'); else toast('连不上服务器，这次没有兑换，请稍后再试。'); });
  }
  function savePage() { try { localStorage.setItem(PKEY, page); } catch (e) {} }

  /* ---------- 精灵实例 ---------- */
  function mon(u) { return ACC.mon(acc, u); }
  function stageOf(s, lv) { return ACC.stageOf(s, lv); }
  // 异色：true 是第一种异色，2 是第二种（更稀有）
  function shinyV(v) { return ACC.shinyV(v); }
  function rollShiny(w) { var r = Math.random(); return w.shiny2 && r < w.shiny2 ? 2 : !!(w.shiny && r < (w.shiny2 || 0) + w.shiny); }
  // 形态切换装置：每用一个，这只精灵永久解锁一个更小的形态（m.fu 里记着解锁了哪些）；
  // 解锁过的形态和原本的形态之间随时免费切换（m.fs 是现在显示的形态）。只改外观，数值、技能都不变
  function shownStage(m) { return ACC.shownStage(m); }
  function formLabel(s, i) { var n = formRawName(s, i); return n ? n.replace('?', '') : s.name + '·' + stageLabel(s, i); }
  function form(m) { return ACC.form(m); }   // 规则在 js/engine/acc.js（服务器和浏览器共用），下同
  // 普通技能：第 1 个 LV1 习得，之后每 5 级学会下一个（LV5、LV10、LV15……）；隐藏技能暂按 LV50
  function learnLv(i) { return ACC.learnLv(i); }
  function moveLv(sid, mv) { var s = SPMAP[sid], i = s.moves.indexOf(mv); return i >= 0 ? learnLv(i) : 50; }
  // hl：这只精灵已领悟的隐藏技能。有领悟条件的隐藏技能只能在战斗中领悟；没写条件的仍然 LV50 习得。
  // 不传 hl（剧情里的对手）时沿用旧规则：LV50 起隐藏技能全部可用。
  // 技能栏里没法装备的技能，旁边写清楚原因（2026-10-18：隐藏技能不再一律写「LV50 习得」）
  function hlItemOf(sid) { for (var k in USE_ITEMS) if (USE_ITEMS[k].kind === 'jade' && USE_ITEMS[k].sids && USE_ITEMS[k].sids.indexOf(sid) >= 0) return k; return null; }
  function lockText(m, mv) {
    if (!M[mv] || !M[mv].hidden) return 'LV' + moveLv(m.sid, mv) + ' 习得';
    if (HL_GATED[m.sid]) { var it = hlItemOf(m.sid); return (m.hl || []).indexOf(mv) >= 0 ? '已解锁 · LV' + HIDDEN_MIN_LV + ' 才能装备' : '未解锁 · 用 ' + (it ? USE_ITEMS[it].cost : 100) + ' 个「' + (it ? itemName(it) : '道具') + '」解锁'; }
    if (LEARN[mv]) return (m.hl || []).indexOf(mv) >= 0 ? '已领悟 · LV' + HIDDEN_MIN_LV + ' 才能装备' : '未领悟 · 在战斗中' + LEARN[mv];
    return 'LV50 习得';
  }
  function hidOk(lv, hl, n) { return ACC.hidOk(lv, hl, n); }   // 战斗中领悟的隐藏技能也要 LV40 以上才能用（HIDDEN_MIN_LV 在 battle.js）
  /* 2026-10-18：这些精灵的隐藏技能改成只能用道具解锁（星球特产、BOSS专属道具、死神代币、三主宠的地球元素），不再在战斗中领悟。
   * 2026-10-24 起解锁按个体记（m.hl）：道具用在哪一只身上，只有那一只能用（LV40 以上才能装备）。 */
  // HL_GATED 定义在文件开头（读存档时就要用到）
  function spHL(sid) { return (acc && acc.hlSp && acc.hlSp[sid]) || []; }
  function avail(sid, lv, hl) { return ACC.avail(sid, lv, hl); }
  function defaultMoves(sid, lv, hl) { return ACC.defaultMoves(sid, lv, hl); }
  // 电脑精灵的技能表（2026-10-19）：以默认配招为底，60% 换掉 1 个、其中又有 40% 再换 1 个，换成它会的其他技能（不总是最优组合）
  function foeMoves(sid, lv, hl) { return ACC.foeMoves(sid, lv, hl, Math.random); }
  // 商城、兑换、冶炼等列表里的简短介绍（2026-10-19）：有 sd 用 sd，否则只取介绍的第一句
  function shortD(it) { if (!it) return ''; if (it.sd) return it.sd; var d = String(it.d || ''), m = d.match(/^[^。！？]*[。！？]/); return m ? m[0] : d; }
  function randNat() { return ACC.randNat(Math.random); }
  function newMon(sid, lv) { var m = ACC.newMon(acc, sid, lv); save(); return m; }
  // 天赋：六项能力各一个 0~31 的随机数，越高越强（满 31 和天赋系统上线前一样）
  function randIv() { return ACC.randIv(Math.random); }
  function ivOk(iv) { return ACC.ivOk(iv); }
  function ivOf(m) { return ACC.ivOf(m); }
  // 天赋评级（2026-10-17）：按六项天赋合计（0~186）分五档，颜色 白 / 绿 / 蓝 / 紫 / 橙
  var IV_GRADE = [[170, '极品', 'g5'], [150, '稀', 'g4'], [120, '优', 'g3'], [90, '良', 'g2'], [0, '一般', 'g1']];
  function ivGrade(m) { var iv = ivOf(m); if (!iv) return null; var t = STAT_KEYS.reduce(function (a, k) { return a + iv[k]; }, 0); for (var i = 0; i < IV_GRADE.length; i++) if (t >= IV_GRADE[i][0]) return { n: IV_GRADE[i][1], c: IV_GRADE[i][2], s: t }; return null; }
  function ivSumOf(m) { var iv = ivOf(m); return iv ? STAT_KEYS.reduce(function (a, k) { return a + iv[k]; }, 0) : -1; }
  function gradeTag(m) { var g = ivGrade(m); return g ? '<span class="iv-grade ' + g.c + '" title="天赋评级：' + g.n + '（天赋合计 ' + g.s + ' / 186）">' + g.n + '</span>' : ''; }
  function talentsHTML(m, detailed) {
    var iv = ivOf(m), sum = ivSumOf(m); if (!iv) return '<p class="hint">暂无天赋资料</p>';
    return '<section class="talent-block"><div class="talent-summary" title="一般：0～89；良：90～119；优：120～149；稀：150～169；极品：170～186"><span>天赋评级 ' + gradeTag(m) + '</span><small>合计 <b>' + sum + '</b>/186</small></div>' + (detailed ? '<div class="talent-grid">' + STAT_KEYS.map(function (k) { return '<span>' + BASE_NAME[k] + ' <b>' + iv[k] + '</b><small>/31</small></span>'; }).join('') + '</div>' : '') + '</section>';
  }
  function evSum(m) { return STAT_KEYS.reduce(function (a, k) { return a + ((m.ev && m.ev[k]) || 0); }, 0); }
  function natText(nat) { var n = NATURES[nat]; return n ? BASE_NAME[n[0]] + ' +10%，' + BASE_NAME[n[1]] + ' −10%' : '各项能力无修正'; }
  // 胜利后，出战过的精灵各得 1 点可分配学习力（总量不超过 750）
  function giveEv(units, n) { var got = ACC.giveEv(acc, units, n); save(); return got.map(function (u) { return form(mon(u)).name; }); }
  /* 经验：每升一级所需经验以「等级³ 的差」为基础，按等级段调整系数（expK），expTab()[lv] = 到达该等级所需的累计经验
   * 经验曲线与旧存档换算在 js/engine/acc.js。 */
  var MAX_LV = 100;
  /* 等级上限：LV75、LV80各需500个对应道具；之后每2级需500个对应道具和1个圣杯 */
  var BASE_CAP = 70, CAP_STEPS = GROW.CAP_STEPS;
  function capLv(m) { return ACC.capLv(m); }
  function atCap(m) { return m.lv >= capLv(m); }
  var GEM_OF = GROW.GEM_OF;   // 哪种属性用哪种星球特产解锁等级上限（grow.js）
  var CAP_SID = GROW.CAP_SID;
  function capGem(m) { return GROW.capGem(m); }
  function capNext(m) { return GROW.capNext(m); }
  function expV() { return ACC.EXP_VERSION; }
  function expK(lv) { return ACC.expK(lv); }   // v5（2026-10-18 晚）：60 级以上是 v4 的 0.7 倍（v4 是 ×24，太难升了）
  function expTab() { return ACC.expTab(); }
  function expAt(lv) { return ACC.expAt(lv); }
  function lvOf(exp) { return ACC.lvOf(exp); }
  function fmt(n) { return Math.floor(n).toLocaleString('en-US'); }
  function giveExp(m, amt) { return gainExp(m, amt, true); }
  // fromPool：从经验分配器里扣；否则是战斗直接获得
  function gainExp(m, amt, fromPool) {
    var g = ACC.gainExp(acc, m, amt, fromPool); if (!g) return null;
    if (typeof REW !== 'undefined' && REW.collect) REW.gains.push({ u: g.u, lv0: g.lv0, exp0: g.exp0, amt: g.amt });
    save(); return gainMsg(g);
  }
  // 把一次加经验的结果写成提示（服务器结算的也用这个）
  function gainMsg(g) {
    var msg = g.name1 + ' 获得了 ' + fmt(g.amt) + ' 点经验';
    if (g.lv1 > g.lv0) { msg += '，升到了 LV' + g.lv1 + '！'; setTimeout(function () { checkTitles(); renderTitle(); }, 0); }
    else msg += '。';
    if (g.st1 > g.st0) msg += g.name0 + ' 进化成了 ' + g.name1 + '！';
    var regular = g.learned || [], eq = g.equipped || [];
    if (regular.length) msg += '学会了新技能：' + regular.map(function (n) { return '「' + n + '」'; }).join('、') + (eq.length ? (eq.length === regular.length ? '，已自动装备。' : '，其中' + eq.map(function (n) { return '「' + n + '」'; }).join('、') + '已自动装备。') : '。出战技能已满，可在下方替换。');
    if (g.hid && g.hid.length) msg += '领悟了隐藏技能：' + g.hid.map(function (n) { return '「' + n + '」'; }).join('、') + '。';
    return msg;
  }
  function teamsOf(u) { var r = []; acc.teams.forEach(function (t, i) { var k = t.indexOf(u); if (k >= 0) r.push({ t: i, lead: k === 0 }); }); return r; }
  function stat(m, k) { return fullStat(SPMAP[m.sid].base[k], k, m.lv, m.ev, m.nat, ivOf(m)); }

  /* ---------- 顶栏、导航 ---------- */
  function renderTop() {
    document.body.classList.toggle('no-acc', !ready());
    $('onboard').hidden = ready();
    if (!ready()) { renderOnboard(); return; }
    migrateMats(); storyFix();   // 旧存档的剧情补发（服务器结算，js/engine/story.js 的 legacy）
    $('who-name').textContent = acc.name;
    renderRes();
    renderAvatar(); renderGender();
    renderPersonalFacts();
    checkTitles(); renderTitle();
    if (page === 'arena' && !deptOpen('孝感')) page = 'bag';
    if (page === 'dex' && !dexOpen()) page = 'bag';
    if (page === 'shop') page = 'explore';
    if (page === 'ship' && typeof ex !== 'undefined' && ex) { page = 'explore'; ex.view = 'sites'; ex.planet = 'jingchu'; if (ex.mode === 'replay') ex.mode = null; }   // 2026-10-28：飞船终端 = 荆楚号舰体图
    if (page === 'holo') page = 'log';   // 关闭活动主页，兼容旧的页面记忆。
    navSync();
    syncBattle();
    deliverMail(); checkRankRewards(); daily();
    setTimeout(function () { storyNewsCheck(); newsCheck(); }, 1500);
    ['holo', 'arena', 'log', 'christmas', 'bag', 'store', 'release', 'dex', 'items', 'social', 'explore'].forEach(function (p) { $('pg-' + p).hidden = p !== page; });
    if (page !== 'bag' && !(page === 'store' && ui.storePanel === 'detail') && ui.bagPanel) closeBagPanel();
    if (page !== 'store') ui.storePanel = null;
    if (page !== 'dex') ui.dexPanel = false;
    renderRename();
    if (page === 'arena' && window.HSARENA && $('battle').hidden) {
      HSARENA.refresh();
      if (HSARENA.current()) HSBATTLE.renderMode();
    }
    if (page === 'social') { if (window.HSSOCIAL) window.HSSOCIAL.render(); }
    else if (page === 'bag') renderBag();
    else if (page === 'log') renderLog();
    else if (page === 'christmas') renderChristmas();
    else if (page === 'dex') renderDex2();
    else if (page === 'store') renderStore();
    else if (page === 'release') renderRelease();
    else if (page === 'items') renderItems();
    else if (page === 'explore') renderExplore();
    else if (page === 'holo') renderHolo();
    if (typeof bgmScene === 'function') bgmScene();
  }
  function renderRes() {   /* 2026-11-02：顺便刷新小红点 */
    if (typeof navDots === 'function') setTimeout(navDots, 0);
    if (acc && acc.farm && acc.farm.assist && acc.farm.assist.garden) setTimeout(farmSyncHelpers, 0);
    $('res').textContent = ''; $('res').hidden = true; setTimeout(renderQBadge, 0); }
  // 导航高亮：飞船内的场景归「飞船终端」，精灵相关页面归「精灵一览」。
  // 舰内场景也会在打开其他大栏后保留，用场景本身判断它属于哪个入口。
  var SHIP_VIEWS = { summon: 1, area: 1, shop: 1, forge: 1, nursery: 1, medal: 1, farm: 1, seedshop: 1, spa: 1, home: 1, room: 1, teashop: 1, baseshop: 1 };
  var SHIP_SIDE = { jingchu: 1, station: 1, sarena: 1 }, SHIP_HUBS = { bosshub: 1, wkhub: 1, weekly: 1, ewk: 1, endless: 1, mmArena: 1, mmGacha: 1 };
  function isShipView() {
    if (!ex || ex.mode) return false;
    var P = ex.view === 'sites' && planetOf(ex.planet);
    return !!(SHIP_VIEWS[ex.view] || SHIP_HUBS[ex.view] || (ex.view === 'boss' && ex.bossFrom === 'hub') || (P && (SHIP_SIDE[P.id] || P.inStation)));
  }
  function navSync() {
    var ship = page === 'explore' && isShipView();
    [].forEach.call(document.querySelectorAll('#mainnav .nav'), function (b) {
      var pg = b.dataset.page, on = ship ? pg === 'ship' : pg === page || (page === 'arena' && pg === 'ship') || ((page === 'store' || page === 'release' || page === 'dex') && pg === 'bag');   // 精灵仓库、图鉴在「精灵一览」里；荆楚号在「飞船终端」里
      b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
    });
    setTimeout(navDots, 0);
  }
  function go(p, mode, after) {
    if (battlePending()) return;
    cancelDestinationLoad();
    if (p === 'christmas' && PVE.helenaOpen(acc) && !prog('helenaArrival').done && !(typeof SPA !== 'undefined' && SPA.on && ex.view === 'spa')) {
      loadDestination('正在载入圣诞序章～', vnAssets('helenaArrival'), function () {
        stopTimers(); page = 'explore'; ex.planet = 'helena'; ex.view = 'vn';
        startVN0('helenaArrival', 'replay', $('pg-explore')); savePage(); renderTop(); HSVIEW.to(0, 0);
      });
      return;
    }
    if (p !== 'explore' && $('en-modal')) $('en-modal').remove(); if (typeof SPA !== 'undefined' && SPA.on && page === 'explore' && ex.view === 'spa' && p !== 'explore') { spaLeaveAsk(function () { go(p, mode, after); }); return; }
    if (p === 'items' && page !== 'items') {
      loadDestination('正在打开储存箱～', storageImages(), function () { switchPage(p); }, { delay:0, failed:'储存箱的图片还没加载好' });
      return;
    }
    if (p === 'arena') { enterArena(mode, null, after); return; }
    switchPage(p);
  }
  function switchPage(p) {
    if (p !== 'arena' && page === 'arena' && window.HSARENA) HSARENA.home();
    if (ex.mode === 'replay' && p !== 'explore') { stopTimers(); ex.mode = null; ex.view = 'sites'; }
    PAGE_Y[page] = HSVIEW.y();
    if (p === 'log' && page !== 'log') ui.logSel = null;
    page = p; ui.pick = -1; savePage(); renderTop();
    var y0 = PAGE_Y[p] || 0;
    HSVIEW.to(0, y0);
    requestAnimationFrame(function () { if (page === p) HSVIEW.to(0, y0); });
  }
  var PAGE_Y = {};   // 2026-11-01：切换大栏时记住每一栏的滚动位置，回来时停在原来的地方
  $('mainnav').addEventListener('click', function (e) {
    var b = e.target.closest('[data-page]'); if (!b || b.disabled || battlePending()) return;
    if (b.classList.contains('lockA')) {
      if (b.dataset.page === 'dex') toast('读完星际探索 · 荆楚号 · 学院部的剧情后，「黄冈秘鉴」才会开放。', prog('board').done ? '前往学院部' : '', '黄冈');
      else toast('登上荆楚号后就可以前往孝感大厅。');
      return;
    }
    if (b.dataset.page === 'christmas') ui.xmasPanel = 'home';
    if (b.dataset.page === 'explore' && isShipView()) ex.view = 'planets';
    go(b.dataset.page);
  });
  function toast(msg, act, area) {
    if (typeof REW !== 'undefined' && REW.capture && !act) { REW.lines.push(String(msg)); return; }   // 对战刚结束：消息收进奖励面板，不弹提示条
    var t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t);
      t.addEventListener('click', function (e) { var g = e.target.closest('[data-tgo]'); if (g) { t.hidden = true; ex.planet = 'jingchu'; go('explore'); teleport(g.dataset.tgo); } }); }
    t.innerHTML = '<span>' + esc(msg) + '</span>' + (act ? '<button type="button" class="btn" data-tgo="' + (area || '孝感') + '">' + act + '</button>' : '');
    t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, Math.min(12000, 4200 + msg.length * 60));
  }
  // 竞技对战进行中时锁住其他大栏，避免中途离开
  function syncBattle() {
    var inB = !$('battle').hidden, story = typeof ex !== 'undefined' && ex.fighting;
    if ($('arena-crumb')) $('arena-crumb').hidden = inB || story;
    [].forEach.call(document.querySelectorAll('#mainnav .nav'), function (b) {
      var pg = b.dataset.page, lockA = (pg === 'arena' && !deptOpen('孝感')) || (pg === 'dex' && !dexOpen());
      b.disabled = inB && (story || pg !== 'arena');
      if (lockA) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.title = inB && b.disabled ? '对战进行中，结束后才能切换' : lockA ? (pg === 'dex' ? '读完星际探索 · 荆楚号 · 学院部的剧情后开放' : '登上荆楚号后开放孝感大厅') : '';
      if (pg === 'arena') b.classList.toggle('lockA', lockA);
      if (pg === 'dex') { b.classList.toggle('lockA', lockA); b.querySelector('small').textContent = lockA ? '在学院部解锁' : (acc ? '已点亮 ' + litCount() + ' / ' + DEX_ALL.length + ' 类' : '精灵图鉴'); }
    });
  }
  new MutationObserver(function () { syncBattle(); if (ready() && $('battle').hidden) checkRankRewards(); }).observe($('battle'), { attributes: true, attributeFilter: ['hidden'] });
  // 个人信息与二级称号面板
  function renderPersonalFacts() {
    $('personal-name').textContent = acc.name;
    $('who-info').innerHTML = [['登录账号', window.CLOUD && CLOUD.user() || '本地存档'], ['军衔', milName()], ['拥有精灵', acc.mons.length + ' 只'], ['创建时间', new Date(acc.created).toLocaleDateString('zh-CN')]].map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(x[1]) + '</b></div>'; }).join('');
  }
  function openPersonal() {
    if (!acc) return;
    $('who-menu').classList.add('soc-dlg'); $('who-menu').hidden = false; $('who-btn').setAttribute('aria-expanded', 'true');
    renderPersonalFacts(); renderAvatar(); renderGender(); renderTitle(); renderRename();
    var focus = renaming ? $('rn-name') : $('who-menu').querySelector('[data-personal-close]');
    if (focus) focus.focus({ preventScroll:true });
  }
  function closePersonal(focus) {
    var menu = $('who-menu'); menu.hidden = true; menu.classList.remove('soc-dlg'); $('who-btn').setAttribute('aria-expanded', 'false');
    if (focus !== false) $('who-btn').focus({ preventScroll:true });
  }
  function personalKeys(e, root, close) {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var list = Array.from(root.querySelectorAll('button,input,select,a,textarea')).filter(function (n) { return !n.disabled && n.getClientRects().length && (n.type !== 'radio' || n.checked); }), first = list[0], last = list[list.length-1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  $('who-btn').addEventListener('click', function (e) { e.stopPropagation(); if ($('who-menu').hidden) openPersonal(); else closePersonal(); });
  $('who-menu').addEventListener('click', function (e) { if (e.target === this || e.target.closest('[data-personal-close]')) { e.stopPropagation(); closePersonal(); } });
  $('who-menu').addEventListener('keydown', function (e) { personalKeys(e, this, closePersonal); });
  document.addEventListener('click', function (e) { if (!e.target.closest('#who, #personal-titles')) closePersonal(false); });
  /* ---------- 称号 ---------- */
  var TITLES = [
    // grp：授勋馆里的分组（story 剧情与探索 / lv 等级 / season 排位赛季 / type 属性）
    { id: 'trainee', n: '见习做题家', d: '在黄冈秘鉴中点亮 3 类精灵', ok: function () { return litCount() >= 3; } },
    { id: 'senior', n: '资深做题家', d: '在黄冈秘鉴中点亮 10 类精灵', ok: function () { return litCount() >= 10; } },
    { id: 'elite', n: '精英做题家', d: '在黄冈秘鉴中点亮 30 类精灵', ok: function () { return litCount() >= 30; } },
    { id: 'master', n: '大师做题家', d: '在黄冈秘鉴中点亮 50 类精灵', ok: function () { return litCount() >= 50; } },
    { id: 'scholar', n: '学习王', d: '在黄冈秘鉴中点亮 100 类精灵', ok: function () { return litCount() >= 100; } },
    { id: 'collector', n: '实验班收藏家', d: '拥有 1 类稀有精灵（捕捉后在学院部汇报）', ok: function () { return !!(acc.story && acc.story.rare_r && acc.story.rare_r.done); } },
    { id: 'rare5', n: '考点收藏家', d: '拥有 5 类稀有精灵', ok: function () { return rareKinds() >= 5; } },
    { id: 'rare15', n: '必刷题收藏家', d: '拥有 15 类稀有精灵', ok: function () { return rareKinds() >= 15; } },
    { id: 'purifier', n: '芙罗拉净化者', d: '完成芙罗拉星的星球任务「祛除瘴气」', ok: function () { return !!(acc.purge && acc.purge.n >= 30); } },
    { id: 'force', n: '原力掌控者', d: '击败困难难度的BOSS「泰戈尔」', ok: function () { return bossWon('tiger', 2); } },
    { id: 'guardian', n: '净土守护', d: '击败困难难度的BOSS「荒芜」', ok: function () { return bossWon('barren', 2); } },
    { id: 'odoClean', n: '深海清洁工', d: '击败困难难度的BOSS「奥多亚克」', ok: function () { return bossWon('odo', 2); } },
    { id: 'reaper', n: '死神', d: '击败先驱之塔第 60 层的死神「帕努托尔」', ok: function () { return !!(acc.tower && acc.tower.clears > 0); } },
    { id: 'xcking', n: '行测之王', d: '通过日透骨消的考核，领取挖矿钻头', ok: function () { return !!acc.drill; } },
    { id: 'spa120', n: '温泉爱好者', d: '泡温泉累计 120 分钟', ok: function () { return spaMinTotal() >= 120; } },
    { id: 'spa600', n: '温泉达人', d: '泡温泉累计 600 分钟', ok: function () { return spaMinTotal() >= 600; } },
    { id: 'spa3000', n: '温泉鉴赏家', d: '泡温泉累计 3000 分钟', ok: function () { return spaMinTotal() >= 3000; } }
  ];
  function spaMinTotal() { return Math.floor(((acc.spa && acc.spa.ms) || 0) / 60000); }   // 泡温泉累计时长（2026-10-20 起记录）
  // 等级成就：有 1 只 / 5 只精灵达到 25、50、75、100 级
  AWD.MILESTONE_TITLES.forEach(function (T) { TITLES.push({ id: T.id, n: T.n, d: T.d, ok: function () { return T.ok(acc); } }); });
  TITLES.forEach(function (T) { T.grp = 'story'; });
  // 做题大王争霸赛（2026-10-19）：比赛结束时按名次发（acc.ctPlace[赛事] = 名次，0 是冠军）
  [['s1king', 'S1做题大王', '获得第一届做题大王争霸赛冠军', function (k) { return k === 0; }], ['s1prince', 'S1做题小王', '获得第一届做题大王争霸赛亚军', function (k) { return k === 1; }], ['s1zone', 'S1做题区', '参加第一届做题大王争霸赛', function (k) { return k >= 0; }]].forEach(function (x) {
    TITLES.push({ id: x[0], grp: 'season', n: x[1], d: x[2], ok: function () { var k = acc.ctPlace && acc.ctPlace.quiz1; return k != null && x[3](k); } });
  });
  function lvCount(lv) { return acc.mons.filter(function (m) { return m.lv >= lv; }).length; }
  [[25, '达人'], [50, '高手'], [75, '狂人'], [100, '神人']].forEach(function (L) {
    TITLES.push({ id: 'one' + L[0], grp: 'lv', n: '单科' + L[1], d: '有 1 只精灵达到 ' + L[0] + ' 级', ok: function () { return lvCount(L[0]) >= 1; } });
  });
  [[25, '达人'], [50, '高手'], [75, '狂人'], [100, '神人']].forEach(function (L) {
    TITLES.push({ id: 'all' + L[0], grp: 'lv', n: '全科' + L[1], d: '有 5 只精灵达到 ' + L[0] + ' 级', ok: function () { return lvCount(L[0]) >= 5; } });
  });
  // 排位赛季称号：保留 S1 已有称号，本赛季按 S2 段位授予新称号（黑铁是起始段位，不发）
  for (var sr = 1; sr < RANKS.length; sr++) (function (r) {
    TITLES.push({ id: 'S1-' + r, grp: 'season', n: 'S1' + RANKS[r], d: 'S1赛季限定称号', season: true, ok: function () { return false; } });
    TITLES.push({ id: RANK_SEASON.id + '-' + r, grp: 'season', n: RANK_SEASON.id + RANKS[r], d: '排位赛季S2达到' + RANKS[r] + '段位', season: true, ok: function () { return rankBest() >= r; } });
  })(sr);
  /* 属性称号：按精灵种类数统计（同一条进化线算 1 种，双属性精灵两个属性都算）
   * 收藏家：拥有 N 种该属性的精灵；训练师：N 种 LV50 以上；专家：5 种 LV80 以上 */
  var TITLE_TYPES = Object.keys(TYPE_COLOR).filter(function (t) { return t !== '无'; });
  var TYPE_TIERS = [
    { k: 'c', n: '收藏家', lv: 0, steps: [[3, '见习'], [6, '资深'], [10, '精英'], [15, '大师']] },
    { k: 't', n: '训练师', lv: 50, steps: [[1, '见习'], [3, '资深'], [5, '精英'], [10, '大师']] },
    { k: 'x', n: '专家', lv: 80, steps: [[5, '']] }
  ];
  function typeKinds(t, lv) { var o = {}; acc.mons.forEach(function (m) { var s = SPMAP[m.sid]; if (s && s.types.indexOf(t) >= 0 && m.lv >= lv) o[m.sid] = 1; }); return Object.keys(o).length; }
  TITLE_TYPES.forEach(function (t) {
    TYPE_TIERS.forEach(function (G) {
      G.steps.forEach(function (st) {
        TITLES.push({ id: 'ty' + G.k + st[0] + '-' + t, grp: 'type', type: t, tier: G.k, need: st[0], n: st[1] + t + '系' + G.n,
          d: '拥有 ' + st[0] + ' 种' + (G.lv ? ' LV' + G.lv + ' 以上的' : '') + t + '属性精灵',
          prog: function () { return typeKinds(t, G.lv); }, ok: function () { return typeKinds(t, G.lv) >= st[0]; } });
      });
    });
  });
  /* 称号奖励：每获得一个称号，得累积经验（进经验背包）、能量和功勋点（数额暂定）
   * 功勋点：存档 acc.merit（余额，暂时还没有用途）；每得 1 功勋点同时得 1 功勋经验 acc.meritXp，攒够了在授勋馆晋升军衔 */
  var TITLE_RW = RW.TITLE_RW;
  var TYPE_RW = RW.TYPE_RW;
  function titleRw(T) { return RW.titleRw(T); }   // 规则在 js/engine/rewards.js
  function rwText(r) { return '累积经验 ×' + fmt(r.exp) + '、能量 ×' + fmt(r.energy) + '、功勋点 ×' + fmt(r.merit); }
  function giveMerit(n) { earn('misc', 'merit', { merit: n, meritXp: n }); }   // 旧写法：新代码请直接用 earn，写明来源
  // 军衔：功勋经验攒够当前军衔的晋升所需，就能在授勋馆晋升（消耗功勋经验）。数额暂定
  // 2026-10-18：每个军衔细分成几个阶级（下等兵 / 二等兵 / 一等兵 / 上等兵，下士1~3 …… 大校1~3，将军），晋升的路更长
  var MIL_TIERS = [['下等兵', '二等兵', '一等兵', '上等兵'], '下士', '中士', '上士', '少尉', '中尉', '上尉', '少校', '中校', '上校', '大校', ['将军']];
  var RANKS_MIL = [], MIL_COST = [], MIL_TIER_OF = [];
  MIL_TIERS.forEach(function (t, ti) { (Array.isArray(t) ? t : [t + '1', t + '2', t + '3']).forEach(function (n) { RANKS_MIL.push(n); MIL_TIER_OF.push(ti); }); });
  // 每一阶晋升要的功勋经验：从 80 起，每阶多 10%（数额暂定）。比旧军衔贵得多：旧的中尉大约只够到新的下士2
  for (var mi = 0; mi < RANKS_MIL.length - 1; mi++) MIL_COST.push(Math.round(80 * Math.pow(1.1, mi)));
  var MIL_COST_V1 = [20, 40, 60, 100, 150, 200, 300, 400, 500, 700, 900, 1200], MIL_V2_IDX = [0, 3, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34];
  // 旧军衔换算、晋升：交易 promote（js/engine/award.js）
  var milBusy = false;
  function milRank() {
    if (acc.milV !== 3) {
      var C = { milRank: acc.milRank, milV: acc.milV, meritXp: acc.meritXp }; AWD.milMigrate(C);
      if (!milBusy) { milBusy = true; setTimeout(function () { txRun('promote', { a: 'migrate' }, function () { milBusy = false; renderTop(); }, function () { milBusy = false; }); }, 0); }
      return C.milRank;
    }
    return Math.max(0, Math.min(RANKS_MIL.length - 1, acc.milRank | 0));
  }
  function milName() { return RANKS_MIL[milRank()]; }
  function promote() {
    var r = milRank(), c = MIL_COST[r];
    if (r >= RANKS_MIL.length - 1 || !((acc.meritXp || 0) >= c)) return;
    txRun('promote', { a: 'up' }, function () { toast('晋升成功！你的军衔现在是「' + milName() + '」。'); renderTop(); if (ex.view === 'medal') renderMedal(); });
  }
  // 称号：服务器判断、发奖励（交易 title，js/engine/award.js）；这里先在本机试算，有新的才去结算
  var titleBusy = false;
  function titleEnv() { var d = {}; try { d['hs-rank-v1'] = localStorage.getItem('hs-rank-v1'); } catch (e) {} return { now: Date.now(), data: d }; }
  function checkTitles() {
    if (!ready() || titleBusy) return;
    var dry = AWD.titleCheck(acc, titleEnv(), true);
    if (!dry.got.length && !dry.paid.length) return;
    titleBusy = true;
    txRun('title', {}, function (r) {
      titleBusy = false; renderRes(); renderTitle();
      if (page === 'explore' && ex.view === 'medal') renderMedal();
      var names = (r.got || []).map(titleName).filter(Boolean), sum = r.sum || { exp: 0, energy: 0, merit: 0 }, any = (r.paid || []).length;
      if (names.length) { var tmsg = '获得称号「' + names.join('」「') + '」！' + (any ? '奖励：' + rwText(sum) + '。' : '') + '点右上角的名字即可佩戴。'; toast(tmsg); }
      else if (any) setTimeout(function () { toast('称号奖励到账：' + rwText(sum) + '。'); }, 600);
    }, function () { titleBusy = false; });
  }
  function titleName(id) { var T = TITLES.filter(function (x) { return x.id === id; })[0]; return T ? T.n : ''; }
  function renderTitle() {
    var cur = acc.title && (acc.titles || []).indexOf(acc.title) >= 0 ? acc.title : '';
    $('who-title').textContent = cur ? titleName(cur) : '做题家';
    $('who-title').classList.toggle('has', !!cur);
    $('personal-title').textContent = cur ? titleName(cur) : '未佩戴称号';
    var own = TITLES.filter(function (T) { return (acc.titles || []).indexOf(T.id) >= 0; });
    $('title-box').innerHTML = '<b>展示称号 <small class="tt-n">已获得 ' + own.length + ' 个</small></b><p>' + (cur ? esc(titleName(cur)) : '当前未佩戴') + '</p><button type="button" class="btn" data-personal-titles>更换称号</button>';
  }
  function openTitlePicker() {
    closePersonal(false);
    var old = $('personal-titles'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'personal-titles'; d.className = 'soc-dlg';
    var own = TITLES.filter(function (T) { return (acc.titles || []).indexOf(T.id) >= 0; }), cur = (acc.titles || []).indexOf(acc.title) >= 0 ? acc.title : '';
    d.innerHTML = '<section class="soc-box personal-titles-box" role="dialog" aria-modal="true" aria-labelledby="personal-titles-heading"><header class="personal-header"><h2 id="personal-titles-heading">展示称号 <small>' + own.length + '</small></h2><button type="button" class="btn ghost" data-titles-back>返回个人信息</button></header><p class="hint">点选即可佩戴。全部称号和获得方式可在荆楚号 · 黄冈 · 学院部的授勋馆查看。</p><div class="personal-title-list" role="radiogroup" aria-label="选择展示称号">' + [{ id:'', n:'不佩戴', d:'使用默认的做题家称呼' }].concat(own).map(function (T) { return '<label class="tt-opt"><input type="radio" name="title" value="' + T.id + '"' + (cur === T.id ? ' checked' : '') + '><span><b>' + esc(T.n) + '</b><small>' + esc(T.d) + '</small></span></label>'; }).join('') + '</div></section>';
    function done() { d.remove(); openPersonal(); $('title-box').querySelector('[data-personal-titles]').focus({ preventScroll:true }); }
    d.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === d || e.target.closest('[data-titles-back]')) done(); });
    d.addEventListener('keydown', function (e) { personalKeys(e, d, done); });
    d.addEventListener('change', function (e) { if (e.target.name !== 'title') return; var id = e.target.value; if (id && (acc.titles || []).indexOf(id) < 0) return; acc.title = id || null; save(); renderTitle(); });
    document.body.appendChild(d); d.querySelector('[data-titles-back]').focus();
  }
  /* ---------- 头像：获得过的任意一种精灵形态都能当头像（存档 acc.avatarF = { sid, st 形态, shiny }） ----------
   * 只显示头部（裁切框见 js/data/avfocus.js，由 tools/avatar_focus.py 生成）。
   * 旧存档的 acc.avatar（一只精灵的编号）仍然认，选了新头像后就不用了。
   * 社交的玩家列表、名片、讨论区都会显示（服务器从存档里读，见 server/social.js 的 avatarOf） */
  function avatarMon() { return acc && acc.avatar != null ? mon(acc.avatar) : null; }
  function avatarCur() {   // 现在的头像：{ sid, st, shiny } 或 null
    var F = acc && acc.avatarF; if (F && SPMAP[F.sid] && F.st >= 0 && F.st <= evoLast(SPMAP[F.sid])) return { sid: F.sid, st: F.st | 0, shiny: shinyV(F.shiny), c: cropOk(F.c) };
    var m = avatarMon(); return m ? { sid: m.sid, st: shownStage(m), shiny: shinyV(m.shiny) } : null;
  }
  function avatarForm(spec) { var s = SPMAP[spec.sid]; return spec.st != null && s.evo[spec.st] ? form({ sid: spec.sid, lv: s.evo[spec.st].lv, shiny: spec.shiny }) : form({ sid: spec.sid, lv: spec.lv, shiny: spec.shiny, fs: spec.fs }); }
  // 玩家自己裁的头像框 c = [左, 上, 边长]（按立绘宽度的比例）；没裁过的用自动算的头部框
  function cropOk(c) { return Array.isArray(c) && c.length === 3 && c.every(function (x) { return typeof x === 'number' && isFinite(x) && x > -3 && x < 4; }) && c[2] > 0.05 ? c : null; }
  function faceHTML(img, crop) {   // 只露出裁剪框里的部分
    var key = String(img).split('?')[0], f = typeof AV_FOCUS !== 'undefined' && AV_FOCUS[key], ar = f ? f[3] : AV_AR[key];
    if (crop && ar) f = crop.concat([ar]);
    if (!f) return '<img src="' + img + '" alt="">';
    var l = f[0], t = f[1], sd = f[2]; ar = f[3];
    if (Math.abs(1 - sd) < 0.002) sd = 0.998; if (Math.abs(ar - sd) < 0.002) sd -= 0.004;
    var px = sd < 1 ? l / (1 - sd) * 100 : 50, py = ar > sd ? t / (ar - sd) * 100 : 50;
    return '<span class="av-face" style="background-image:url(\'' + img + '\');background-size:' + (100 / sd).toFixed(1) + '% auto;background-position:' + px.toFixed(1) + '% ' + py.toFixed(1) + '%"></span>';
  }
  var AV_AR = {};   // 没有自动裁切框的立绘：记下高宽比（加载后才知道）
  function avatarInner(spec, name) {
    if (spec && SPMAP[spec.sid]) return faceHTML(avatarForm(spec).img, cropOk(spec.c));
    return esc(Array.from(name || '?')[0] || '?');
  }
  // 获得过的精灵形态：手里每只精灵长到过的形态（含切换装置解锁的），记进 acc.fgot（精灵送走了也还算）
  function formsGot() {
    if (!acc) return {};
    var G = acc.fgot || (acc.fgot = {}), add = false;
    acc.mons.forEach(function (m) {
      var s = SPMAP[m.sid]; if (!s) return; var nat = stageOf(s, m.lv), sh = shinyV(m.shiny) === 2 ? 2 : m.shiny ? 1 : 0;
      for (var i = 0; i <= nat; i++) { var k = m.sid + ':' + i + ':' + sh; if (!G[k]) { G[k] = 1; add = true; } }
    });
    if (add) save();
    return G;
  }
  function renderAvatar() {
    var c = avatarCur(), av = $('who-av');
    av.innerHTML = avatarInner(c, acc.name); av.classList.toggle('img', !!c);
    $('personal-avatar').innerHTML = avatarInner(c, acc.name); $('personal-avatar').classList.toggle('img', !!c);
    $('avatar-box').innerHTML = '<b>头像</b><p>' + (c ? esc(avatarForm(c).name) + (c.shiny ? ' · 异色' : '') : '名字首字（默认）') + '</p><div class="personal-actions"><button type="button" class="btn" id="av-pick">更换头像</button>' + (c && acc.avatarF ? '<button type="button" class="btn ghost" id="av-crop">调整裁剪</button>' : '') + '</div>';
  }
  function openAvatarPicker() {
    closePersonal(false);
    var old = $('av-dlg'); if (old) old.remove();
    var c0 = avatarCur(), curK = c0 ? c0.sid + ':' + c0.st + ':' + (c0.shiny === 2 ? 2 : c0.shiny ? 1 : 0) : '';
    var G = formsGot(), keys = Object.keys(G).filter(function (k) { var p = k.split(':'); return SPMAP[p[0]] && SPMAP[p[0]].evo[+p[1]]; });
    var ord = function (sid) { var n = parseInt((SPMAP[sid].evo[0] || {}).no, 10); return isNaN(n) ? 999 : n; };   // 按图鉴编号排
    keys.sort(function (a, b) { var A_ = a.split(':'), B_ = b.split(':'); return ord(A_[0]) - ord(B_[0]) || A_[0].localeCompare(B_[0]) || A_[1] - B_[1] || A_[2] - B_[2]; });
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'av-dlg';
    d.innerHTML = '<div class="soc-box av-box" role="dialog" aria-modal="true" aria-label="更换头像"><span class="tape l"></span><span class="tape r"></span><span class="step">头像</span><h2>选一只精灵当头像</h2>' +
      '<p class="hint">获得过的精灵形态都能选（包括精灵进化前的样子、异色）。社交、名片和讨论区里，其他船员都会看到。</p>' +
      '<div class="av-grid"><button type="button" class="av-opt' + (c0 ? '' : ' on') + '" data-av=""><span class="pav">' + esc(Array.from(acc.name)[0] || '?') + '</span><small>名字首字</small></button>' +
      keys.map(function (k) { var p = k.split(':'), sp = { sid: p[0], st: +p[1], shiny: +p[2] === 2 ? 2 : !!+p[2] }, f = avatarForm(sp); return '<button type="button" class="av-opt' + (k === curK ? ' on' : '') + '" data-av="' + k + '"><span class="pav img">' + faceHTML(f.img) + '</span><small>' + esc(f.name) + (sp.shiny ? '<span class="shiny-tag">异色</span>' : '') + '</small></button>'; }).join('') +
      '</div><div class="soc-foot"><button type="button" class="btn ghost" data-avx="1">取消</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-avx]')) { d.remove(); return; }
      var b = e.target.closest('[data-av]'); if (!b) return;
      if (b.dataset.av === '') { acc.avatar = null; acc.avatarF = null; save(); renderAvatar(); d.remove(); toast('头像改回了名字首字。'); return; }
      var p = b.dataset.av.split(':'); d.remove();
      openAvatarCrop({ sid: p[0], st: +p[1], shiny: +p[2] === 2 ? 2 : !!+p[2] });   // 选好形态后自己裁剪
    });
  }
  /* 头像裁剪：显示完整立绘，上面一个圆框；拖动圆框选位置，滑块（或滚轮、双指）调大小 */
  function openAvatarCrop(sp) {
    closePersonal(false);
    var old = $('avc-dlg'); if (old) old.remove();
    var img = avatarForm(sp).img, key = String(img).split('?')[0], F0 = typeof AV_FOCUS !== 'undefined' && AV_FOCUS[key];
    var same = acc.avatarF && acc.avatarF.sid === sp.sid && acc.avatarF.st === sp.st && shinyV(acc.avatarF.shiny) === shinyV(sp.shiny) && cropOk(acc.avatarF.c);
    var C = same ? acc.avatarF.c.slice() : F0 ? F0.slice(0, 3) : [0, 0, 1], ar = F0 ? F0[3] : AV_AR[key] || 1;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'avc-dlg';
    d.innerHTML = '<div class="soc-box av-box avc-box" role="dialog" aria-modal="true" aria-label="裁剪头像"><span class="tape l"></span><span class="tape r"></span><span class="step">头像</span><h2>裁剪头像</h2>' +
      '<p class="hint">拖动圆框选位置，用滑块（或滚轮、双指）调大小。圆框里的部分就是头像。</p>' +
      '<div class="avc-main"><div class="avc-stage" id="avc-stage"><div class="avc-img" id="avc-img"></div><div class="avc-ring" id="avc-ring" aria-hidden="true"></div></div>' +
      '<div class="avc-side"><b>预览</b><div class="avc-prev"><span class="pav img big" id="avc-p1"></span><span class="pav img" id="avc-p2"></span><span class="pav img" id="avc-p3" style="width:28px;height:28px"></span></div>' +
      '<label class="avc-zoom">缩放<input type="range" id="avc-z" min="0" max="100" step="1"></label><button type="button" class="btn ghost" data-avcreset="1">自动对准头部</button><button type="button" class="btn ghost" data-avcfull="1">显示完整立绘</button></div></div>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-avcback="1">换一个形态</button><button type="button" class="btn ghost" data-avcx="1">取消</button><button type="button" class="btn primary" data-avcok="1">用这个头像</button></div></div>';
    document.body.appendChild(d);
    var stage = $('avc-stage'), el = $('avc-img'), z = $('avc-z');
    var SMIN = 0.12, SMAX = Math.max(1.2, ar * 1.1);
    var toZ = function (s) { return Math.round(Math.log(SMAX / s) / Math.log(SMAX / SMIN) * 100); }, fromZ = function (v) { return SMAX * Math.pow(SMIN / SMAX, v / 100); };
    function clamp() { var s = C[2]; C[0] = Math.max(-s / 2, Math.min(1 - s / 2, C[0])); C[1] = Math.max(-s / 2, Math.min(ar - s / 2, C[1])); }
    var D = 1, ring = $('avc-ring');
    function draw() {
      clamp(); var SW = stage.clientWidth || 300, SH = stage.clientHeight || 300;
      D = Math.min(SW, SH / ar) * 0.9; var ox = (SW - D) / 2, oy = (SH - D * ar) / 2;   // 完整立绘缩放后放在中间
      el.style.backgroundImage = 'url(\'' + img + '\')'; el.style.backgroundSize = D + 'px auto'; el.style.backgroundPosition = ox + 'px ' + oy + 'px';
      ring.style.left = (ox + C[0] * D) + 'px'; ring.style.top = (oy + C[1] * D) + 'px'; ring.style.width = ring.style.height = (C[2] * D) + 'px';
      ['avc-p1', 'avc-p2', 'avc-p3'].forEach(function (id) { $(id).innerHTML = faceHTML(img, C); });
      z.value = toZ(C[2]);
    }
    function zoomTo(s) { var cx = C[0] + C[2] / 2, cy = C[1] + C[2] / 2; C[2] = Math.max(SMIN, Math.min(SMAX, s)); C[0] = cx - C[2] / 2; C[1] = cy - C[2] / 2; draw(); }
    if (!F0 && !AV_AR[key]) { var im = new Image(); im.onload = function () { ar = AV_AR[key] = im.naturalHeight / im.naturalWidth; SMAX = Math.max(1.2, ar * 1.1); if (!same) C = [0, (ar - 1) / 2, 1]; draw(); }; im.src = img; }
    draw();
    var drag = null, pts = {};
    stage.addEventListener('pointerdown', function (e) { stage.setPointerCapture(e.pointerId); pts[e.pointerId] = { x: e.clientX, y: e.clientY }; drag = { x: e.clientX, y: e.clientY }; e.preventDefault(); });
    stage.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      var ids = Object.keys(pts);
      if (ids.length >= 2) {   // 双指缩放
        var a = pts[ids[0]], b = pts[ids[1]], d0 = Math.hypot(a.x - b.x, a.y - b.y);
        pts[e.pointerId] = { x: e.clientX, y: e.clientY }; a = pts[ids[0]]; b = pts[ids[1]];
        var d1 = Math.hypot(a.x - b.x, a.y - b.y); if (d0 > 0 && d1 > 0) zoomTo(C[2] * d0 / d1); return;
      }
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      C[0] += (e.clientX - drag.x) / D; C[1] += (e.clientY - drag.y) / D; drag = { x: e.clientX, y: e.clientY }; draw();
    });
    var up = function (e) { delete pts[e.pointerId]; var r = Object.keys(pts); drag = r.length ? { x: pts[r[0]].x, y: pts[r[0]].y } : null; };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomTo(C[2] * (e.deltaY > 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
    z.addEventListener('input', function () { zoomTo(fromZ(+z.value)); });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-avcx]')) { d.remove(); return; }
      if (e.target.closest('[data-avcback]')) { d.remove(); openAvatarPicker(); return; }
      if (e.target.closest('[data-avcreset]')) { if (F0) { C = F0.slice(0, 3); draw(); } return; }
      if (e.target.closest('[data-avcfull]')) { var s = Math.max(1, ar); C = [(1 - s) / 2, (ar - s) / 2, s]; draw(); return; }
      if (e.target.closest('[data-avcok]')) {
        acc.avatarF = { sid: sp.sid, st: sp.st, shiny: sp.shiny, c: C.map(function (x) { return Math.round(x * 10000) / 10000; }) }; acc.avatar = null;
        save(); renderAvatar(); d.remove(); toast('头像换成了「' + avatarForm(sp).name + '」。同步到服务器后，其他船员就能看到。');
      }
    });
  }
  $('avatar-box').addEventListener('click', function (e) { e.stopPropagation(); if (e.target.id === 'av-pick') openAvatarPicker(); if (e.target.id === 'av-crop' && acc.avatarF) openAvatarCrop({ sid: acc.avatarF.sid, st: acc.avatarF.st, shiny: shinyV(acc.avatarF.shiny) }); });
  /* ---------- 改名卡：商城 1000 能量，在名字菜单里使用 ---------- */
  var renaming = false;
  function renderRename() {
    var n = (acc && acc.items && acc.items.rename) || 0, box = $('rename-box');
    if (!acc) { box.innerHTML = ''; return; }
    if (renaming && n > 0) {
      box.innerHTML = '<b>改名</b><form class="rn-form" id="rn-form"><input id="rn-name" type="text" maxlength="' + NAME_MAX + '" autocomplete="off" spellcheck="false" value="' + esc(acc.name) + '" aria-label="新的做题家名字">' +
        '<div class="rn-btns"><button type="button" class="btn ghost" id="rn-x">取消</button><button type="submit" class="btn primary">确认改名</button></div><p class="hint" id="rn-msg">最多 ' + NAME_MAX + ' 个字，会消耗 1 张改名卡。</p></form>';
      var inp = $('rn-name'); inp.focus(); inp.select();
      return;
    }
    box.innerHTML = '<b>改名卡</b><p>持有 ' + n + ' 张。' + (n ? '' : '可在荆楚号 · 荆门 · 物资仓储的商城用 1,000 能量兑换。') + '</p>' +
      '<button type="button" class="btn" id="rn-use"' + (n ? '' : ' disabled') + '>使用改名卡</button>';
  }
  $('rename-box').addEventListener('click', function (e) {
    e.stopPropagation();
    if (e.target.id === 'rn-use') { renaming = true; renderRename(); }
    else if (e.target.id === 'rn-x') { renaming = false; renderRename(); }
  });
  $('rename-box').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = Array.from($('rn-name').value.trim()).slice(0, NAME_MAX).join('');
    if (!v) { $('rn-msg').textContent = '名字不能为空'; return; }
    var contentErr = CONTENT.error(v, '做题家名字');
    if (contentErr) { $('rn-msg').textContent = contentErr; return; }
    if (v === acc.name) { $('rn-msg').textContent = '和现在的名字一样'; return; }
    if (!(acc.items.rename > 0)) { renaming = false; renderRename(); return; }
    var old = acc.name;
    acc.items.rename--; acc.name = v; renaming = false; save();
    closePersonal(false); renderTop();
    toast('改名成功：「' + old + '」→「' + v + '」。剧情和名片里都会用新名字。');
  });
  /* ---------- 主角性别：创建账号时选，之后在右上角名字菜单里可以随时换（剧情立绘、名片跟着变） ---------- */
  function gender() { return acc && acc.gender === 'f' ? 'f' : 'm'; }
  function playerArt() { return 'p' + gender(); }
  function renderGender() {
    var box = $('gender-box'); if (!box || !acc) return;
    box.innerHTML = '<b>主角形象</b><div class="gd-opts">' + [['m', '男生'], ['f', '女生']].map(function (g) {
      return '<button type="button" class="gd-opt' + (gender() === g[0] ? ' on' : '') + '" data-gender="' + g[0] + '" aria-pressed="' + (gender() === g[0]) + '"><img src="' + CHARS['p' + g[0]] + '" alt=""><span>' + g[1] + '</span></button>';
    }).join('') + '</div>';
  }
  $('gender-box').addEventListener('click', function (e) {
    e.stopPropagation();
    var b = e.target.closest('[data-gender]'); if (!b || !acc || gender() === b.dataset.gender) return;
    acc.gender = b.dataset.gender; save(); renderGender();
    toast('主角形象已换成' + (acc.gender === 'f' ? '女生' : '男生') + '。剧情立绘和名片都会跟着变。');
  });
  $('title-box').addEventListener('click', function (e) { e.stopPropagation(); if (e.target.closest('[data-personal-titles]')) openTitlePicker(); });
  // 2026-10-21：名字菜单里的「重置存档」按钮已删除（有玩家误点把存档清空了）

  /* ---------- 创建账号：输入名字 → 直接进入省实验中学序章，在张老师指引下挑选精灵 ---------- */
  function clip(v) { return Array.from(v).slice(0, NAME_MAX).join(''); }
  function renderOnboard() {
    var ob = ui.ob, el = $('onboard');
    if (acc && !acc.introDone) {   // 2026-10-22：新玩家要读完全部地球剧情（第一 ~ 三段）才进入游戏
      if (ex.mode !== 'intro' || !$('vn')) { var e0 = INTRO_SITES.filter(function (id) { return !prog(id).done; })[0]; if (!e0) { finishIntro(); return; } startVN(e0, 'intro', el, false); }
      return;
    }
    el.innerHTML = '<div class="onboard"><span class="tape l"></span><span class="tape r"></span>' +
      '<h2>欢迎来到 Flame1Down - 1</h2>' +
      '<p>请先创建账号。选择主角的性别，再给自己起一个做题家名字，最多 ' + NAME_MAX + ' 个字。</p>' +
      '<div class="ob-gender" role="radiogroup" aria-label="性别">' + [['m', '男生'], ['f', '女生']].map(function (g) {
        return '<button type="button" class="ob-g' + ((ob.gender || 'm') === g[0] ? ' on' : '') + '" role="radio" aria-checked="' + ((ob.gender || 'm') === g[0]) + '" data-obg="' + g[0] + '"><img src="' + CHARS['p' + g[0]] + '" alt=""><b>' + g[1] + '</b></button>';
      }).join('') + '</div>' +
      '<form class="namebox" id="ob-form"><input id="ob-name" type="text" autocomplete="off" spellcheck="false" placeholder="输入做题家名字" aria-label="做题家名字" value="' + esc(ob.name) + '">' +
      '<span class="cnt" id="ob-cnt"></span><button class="btn primary" id="ob-next" type="submit">开始</button></form>' +
      '<p class="hint" id="ob-msg">名字会显示在页面最上方，也会出现在剧情对话里。</p></div>';
    var inp = $('ob-name');
    var sync = function () {
      var v = clip(inp.value); if (v !== inp.value) inp.value = v; ob.name = v;
      var n = Array.from(v.trim()).length; $('ob-cnt').textContent = Array.from(v).length + ' / ' + NAME_MAX; $('ob-next').disabled = !n;
    };
    inp.addEventListener('input', sync); sync();
    $('ob-form').addEventListener('submit', function (e) { e.preventDefault(); if (!ob.name.trim()) return; createAccount(ob.name.trim()); });
    el.querySelector('.ob-gender').addEventListener('click', function (e) { var b = e.target.closest('[data-obg]'); if (!b) return; ob.gender = b.dataset.obg; renderOnboard(); });
    setTimeout(function () { try { inp.focus(); } catch (er) {} }, 0);
  }
  $('onboard').addEventListener('click', function (e) { if (ex.mode === 'intro' && $('vn')) vnClick(e); });
  function createAccount(name) {
    var contentErr = CONTENT.error(name, '做题家名字');
    if (contentErr) { var msg = $('ob-msg'); if (msg) msg.textContent = contentErr; return; }
    acc = { v: 1, name: name, gender: ui.ob.gender === 'f' ? 'f' : 'm', created: Date.now(), starter: null, rival: null, next: 1, mons: [], teams: [[], []], active: 0, introDone: false, story: {}, exp: 0, energy: 0, items: {}, expV: expV(), matsV: 1, milV: 3, split8: 1, titles: [], guide: { taskUpdate: 1 } };
    save(); renderTop(); HSVIEW.to(0, 0);
  }
  // 序章里选定初始精灵；Vanber 选克制主角的那只
  function rivalOf(sid) {
    var t = SPMAP[sid].types[0];
    return STARTERS.filter(function (x) { return x !== sid && eff(SPMAP[x].types[0], t) > 1; })[0] || STARTERS.filter(function (x) { return x !== sid; })[0];
  }
  function pickStarter(sid, then) {   // 走交易（js/engine/story.js）
    txRun('story', { a: 'pick', sid: sid }, function (r) { ui.sel = r.u; if (then) then(); });
  }
  var INTRO_SITES = ['school', 'river', 'jiuquan'];
  function finishIntro() {
    acc.introDone = true; ex.mode = null; ex.view = 'planets'; stopTimers(); save();
    $('onboard').innerHTML = '';
    ui.welcome = true; page = 'bag'; savePage(); renderTop(); HSVIEW.to(0, 0);
  }

  /* ---------- 共用：精灵卡片、资料面板 ---------- */
  function monCard(m, cls, extra) {
    var f = form(m), s = SPMAP[m.sid];
    return '<span class="cimg"><img src="' + f.img + '" alt="">' + (m.shiny ? '<span class="shiny-tag">异色</span>' : '') + '</span><span class="nm">' + esc(f.name) + '</span><span class="lv">LV' + m.lv + '</span><span class="tc">' + tchips(s.types) + '</span>' + (extra || '');
  }
  function evoLine(m) {
    var s = SPMAP[m.sid], st = stageOf(s, m.lv);
    return '<div class="evo-line">' + s.evo.map(function (e, i) {
      var n = formRawName(s, i); n = n ? n.replace('?', '') : s.name + '·' + stageLabel(s, i);
      if ((s.placeholder || s.tbdForms) && i > 0) n = '？';
      return (i ? '<span>→ LV' + e.lv + ' →</span>' : '') + '<b class="' + (i === st ? 'cur' : '') + '">' + esc(n) + '</b>';
    }).join('') + '</div>';
  }
  // 2026-10-24：奥多亚克在背包 / 仓库 / Wiki 里可以切换形态查看技能（只是查看，战斗开始依然是稳态）
  var ODO_FORMS = [['', '稳态'], ['atk', '歼灭形态'], ['def', '护阵形态']];
  function odoMoveAs(n, f) { if (!f) return n; if (n === '歼灭形态' && f === 'atk') return '护阵形态'; return ODO_VAR[n] ? ODO_VAR[n][f === 'atk' ? 0 : 1] : n; }
  function odoImgAs(img, f) { var F = typeof FORM_FX_SPRITES !== 'undefined' && FORM_FX_SPRITES.odo; return f && F && F[f] ? F[f] : img; }
  function odoTabs(cur, attr) { return '<div class="odo-tabs"><span class="hint">查看形态</span>' + ODO_FORMS.map(function (x) { return '<button type="button" class="chip' + (x[0] === cur ? ' on' : '') + '" ' + attr + '="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '<span class="hint">只是查看，战斗开始时依然是稳态</span></div>'; }
  function monDetail(m) {
    if (!m) return '<p class="empty-note">点击一只精灵查看资料、配置技能。</p>';
    var s = SPMAP[m.sid], f = form(m), a = avail(m.sid, m.lv, m.hl || []), n = m.moves.length, ts = teamsOf(m.u);
    var odoOn = m.sid === 'odo' && isFin(s, f.stage), odoF = odoOn && ui.odoF && ui.odoF.u === m.u ? ui.odoF.f : '';
    var free = m.evFree || 0, sum = evSum(m), stats = '', iv = ivOf(m), ivSum = iv ? STAT_KEYS.reduce(function (a, k) { return a + iv[k]; }, 0) : 0;
    STAT_KEYS.forEach(function (k) {
      var b = s.base[k], v = stat(m, k), ev = (m.ev && m.ev[k]) || 0, nm = natureMult(m.nat, k), room = Math.min(free, EV_MAX - ev, EV_TOTAL - sum);
      stats += '<span>' + BASE_NAME[k] + '</span><span class="sv' + (nm > 1 ? ' up' : nm < 1 ? ' dn' : '') + '" title="' + (nm > 1 ? '性格加成 +10%' : nm < 1 ? '性格修正 −10%' : '') + '">' + v + (nm > 1 ? '↑' : nm < 1 ? '↓' : '') + '</span>' +
        '<span class="bar"><i style="width:' + Math.min(100, b / 150 * 100) + '%"></i></span><span class="real"><span class="bs">种族值 ' + b + (iv ? ' · ' : '') + '</span>' + (iv ? '<span class="ivv' + (iv[k] >= 31 ? ' max' : iv[k] >= 26 ? ' hi' : iv[k] <= 5 ? ' lo' : '') + '" title="天赋 0~31，越高越强">天赋 ' + iv[k] + '</span>' : '') + '</span>' +
        '<span class="evc">' +
        '<b title="学习力 ' + ev + ' / ' + EV_MAX + '，能力值 +' + Math.floor(ev / 10) + '">' + ev + '<small>+' + Math.floor(ev / 10) + '</small></b>' +
        '<button type="button" data-ev="' + k + '" data-d="1"' + (room > 0 ? '' : ' disabled') + ' aria-label="' + BASE_NAME[k] + '学习力 +1">+1</button><button type="button" data-ev="' + k + '" data-d="10"' + (room > 0 ? '' : ' disabled') + ' aria-label="' + BASE_NAME[k] + '学习力 +10">+10</button></span>';
    });
    stats = '<div class="nat"><b>性格 · ' + m.nat + '</b><span>' + natText(m.nat) + '</span></div>' +
      '<div class="evhead"><b>学习力</b><span>可分配 <b class="' + (free ? 'red' : '') + '">' + free + '</b> · 已分配 ' + sum + ' / ' + EV_TOTAL + '</span><span class="hint">每 10 点学习力 = 1 点能力值，单项最多 ' + EV_MAX + '。战斗胜利后，出战过的精灵各得 1 点。<b>已经分配的学习力不能退回</b>，想好再加。</span></div>' +
      (iv ? '<div class="ivhead"><b>天赋</b><span>合计 ' + ivSum + ' / 186 ' + gradeTag(m) + '</span><span class="hint">每项能力的天赋是 0~31 的随机数，越高越强。用「天赋重组合剂」可以把六项天赋全部重新随机。合计 0~89 一般，90~119 良，120~149 优，150~169 稀，170 以上极品。</span></div>' : '') +
      '<div class="stats evstats">' + stats + '<span class="sum">实际能力值 = LV' + m.lv + ' 的数值（受种族值和天赋影响） + 学习力加成，再乘性格修正' + (s.placeholder ? ' · 数值为占位' : s.unsure && s.unsure.length >= 6 ? ' · 种族值暂定' : '') + '</span></div>';
    var row = function (mv) {
      var M_ = M[odoMoveAs(mv, odoF)] || M[mv], on = m.moves.indexOf(mv) >= 0, ok = a.indexOf(mv) >= 0, id = 'am-' + m.u + '-' + mv;
      var meta = M_.cat + (M_.power ? ' · 威力' + M_.power : '') + (M_.pri ? ' · 先制+' + M_.pri : '') + ' · PP' + M_.pp;
      return '<label class="mrow' + (on ? ' on' : '') + (M_.hidden ? ' hid' : '') + (ok ? '' : ' locked') + '" for="' + id + '">' +
        '<input type="checkbox" id="' + id + '" data-amove="' + mv + '"' + (on ? ' checked' : '') + (ok ? '' : ' disabled') + '>' +
        '<span class="l1"><span class="mn">' + M_.name + '</span>' + atkTip(M_.type) + '<span class="mm">' + meta + '</span>' +
        (M_.hidden ? '<span class="tag sc hidtag" tabindex="0">隐藏<span class="tip" role="tooltip"><b>隐藏技能</b>' + (HL_GATED[m.sid] ? '用道具解锁的特殊技能（解锁一次，同一种族的精灵都能用），精灵要到 LV' + HIDDEN_MIN_LV + ' 以上才能装备' : LEARN[mv] ? '在战斗中领悟的特殊技能，精灵要到 LV' + HIDDEN_MIN_LV + ' 以上才能领悟' : '达到 LV50 时习得') + '</span></span>' : '') +
        (ok ? '' : '<span class="lock">' + lockText(m, mv) + '</span>') + '</span><span class="md">' + esc(M_.d) + '</span></label>';
    };
    var acts = acc.teams.map(function (t, i) {
      var k = t.indexOf(m.u);
      if (k >= 0) return (k > 0 ? '<button class="btn" type="button" data-lead="' + i + '">设为' + tName(i) + '首发</button>' : '') + '<button class="btn ghost" type="button" data-out="' + i + '">移出' + tName(i) + '</button>';
      return '<button class="btn primary" type="button" data-in="' + i + '"' + (t.length >= TEAM_SIZE ? ' aria-haspopup="dialog"' : '') + '>加入' + esc(tName(i)) + (t.length >= TEAM_SIZE ? ' · 换入' : '') + '</button>';
    }).join('');
    return '<span class="tape r"></span>' +
      '<div class="d-head"><button type="button" class="d-art" data-abig="' + m.sid + '|' + f.stage + '" title="点击查看大图" aria-label="查看' + esc(f.name) + '的大图"><img src="' + (odoF && !m.shiny ? odoImgAs(f.img, odoF) : f.img) + '" alt="' + esc(f.name) + '"></button><div>' +
      '<h3>' + (f.no ? '<span class="dexno">No.' + f.no + '</span>' : '') + esc(f.name) + (m.renameUnlocked ? '<button type="button" class="mon-rename-feather" data-monrename="1" aria-label="修改精灵名字" title="改名"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20.2 3.8a5.4 5.4 0 0 1 0 7.6L9 22H2v-7L12.6 3.8a5.4 5.4 0 0 1 7.6 0Z"/><path d="m16 8-14 14M9 15h7"/></svg></button>' : '') + (f.unsure ? '<i class="q" title="字迹没看清">?</i>' : '') + (m.shiny ? '<span class="shiny-tag big" title="异色精灵：和同类长得不一样的稀有配色">异色</span>' : '') + '</h3>' +
      '<p style="margin:0 0 6px"><span class="lvbig">LV' + m.lv + '</span>' + tchips(s.types) + '</p>' +
      '<p class="hint">' + stageLabel(s, f.stage) + (!isFin(s, f.stage) ? ' · 最终进化为' + (s.placeholder || s.tbdForms ? '？' : s.name) : '') +
      (ts.length ? ' · ' + ts.map(function (x) { return tName(x.t) + (x.lead ? '首发' : ''); }).join('、') : ' · 未加入配队') + '</p>' +
      (m.nickname ? '<p class="hint">种族：' + esc(f.speciesName) + '</p>' : '') +
      (f.d ? '<p class="formdesc">' + esc(f.d) + '</p>' : '') + evoLine(m) + formSwitchHTML(m) + (s.placeholder ? '<p class="placeholder-note" style="margin-top:6px">数值和技能还是占位，二阶和最终形态还没画出来</p>' : s.tbdForms ? '<p class="placeholder-note" style="margin-top:6px">二阶和最终形态还没画出来</p>' : '') + '</div></div>' +
      mdFold('exp', '经验', '', expBox(m)) + mdFold('stats', '能力', '性格 · ' + m.nat, stats) +
      mdFold('trait', '特性', esc(s.ability.n), '<div class="trait"><p><b>特性 · ' + esc(s.ability.n) + '</b>　<span class="blue">' + esc(s.ability.d) + '</span></p>' + (s.ability.extra ? '<p class="blue" style="font-size:13px">' + esc(s.ability.extra) + '</p>' : '') +
      (acc.emblems && acc.emblems[m.sid] && EMBLEMS[m.sid] ? '<p><b>纹章 · ' + EMBLEMS[m.sid].m + '</b>　<span class="blue">' + esc(EMBLEMS[m.sid].d) + '</span></p>' : '') + '</div>') +
      mdFold('ins', '刻印', (Array.isArray(m.ins) ? m.ins.filter(Boolean).length : 0) + ' / 3', insHTML(m)) + (monItemsHTML(m) ? mdFold('items', '精灵道具', '', monItemsHTML(m)) : '') +
      mdFold('moves', '出战技能', n + ' / 4', '<div><div class="moves-head"><h4>出战技能 <span class="' + (n === 4 ? 'blue' : 'red') + '">' + n + '/4</span></h4>' +
      '<span class="hint">普通技能 LV1 学会第 1 个，之后每 5 级学会一个；隐藏技能要在战斗中满足特定条件才能领悟</span></div>' +
      (odoOn ? odoTabs(odoF, 'data-odof="' + m.u + '" data-of') : '') +
      '<div class="mlist">' + s.moves.concat(s.hidden).filter(function (mv) { return a.indexOf(mv) >= 0; }).map(row).join('') + '</div>' + nextMoveHint(m) + '</div>') +
      '<div class="d-actions">' + acts + '</div>';
  }
  // 精灵资料的各个板块可以折叠（2026-11-01）：折叠状态记在本机，背包、仓库共用
  var MD_FOLD = {}; try { MD_FOLD = JSON.parse(localStorage.getItem('hs-mdfold') || '{}') || {}; } catch (e) {}
  function mdFold(k, title, sub, inner) {
    if (!inner) return '';
    return '<details class="md-fold" data-mdfold="' + k + '"' + (MD_FOLD[k] ? '' : ' open') + '><summary><b>' + title + '</b>' + (sub ? '<span class="mdf-sub">' + sub + '</span>' : '') + '</summary><div class="mdf-body">' + inner + '</div></details>';
  }
  document.addEventListener('toggle', function (e) {
    var d = e.target; if (!d || !d.dataset || !d.dataset.mdfold) return;
    var k = d.dataset.mdfold; if (d.open) delete MD_FOLD[k]; else MD_FOLD[k] = 1;
    try { localStorage.setItem('hs-mdfold', JSON.stringify(MD_FOLD)); } catch (e2) {}
  }, true);
  // 下一个技能在几级学会（不透露技能名）
  function nextMoveHint(m) {
    var s = SPMAP[m.sid], nx = 0;
    for (var i = 0; i < s.moves.length; i++) if (m.lv < learnLv(i)) { nx = learnLv(i); break; }
    if (!nx && m.lv < 50 && s.hidden.some(function (n) { return !LEARN[n]; })) nx = 50;
    return nx ? '<p class="hint" style="margin-top:6px">下一个技能将在 LV' + nx + ' 学会。</p>' : '';
  }
  function onDetailChange(e) {
    var cb = e.target.closest('input[data-amove]'); if (!cb) return;
    var m = mon(ui.sel); if (!m) return;
    var n = cb.dataset.amove;
    if (cb.checked) { if (m.moves.length >= 4) { cb.checked = false; flash('最多带 4 个技能，先取消一个'); return; } m.moves.push(n); }
    else m.moves.splice(m.moves.indexOf(n), 1);
    var nodes = ['#bag-panel', '#bag-panel .bag-panel-body', '#bag-panel .mlist', '#bag-detail .bag-detail-body', '#store-detail .bag-detail-body'];
    var positions = nodes.map(function (q) { var el = document.querySelector(q); return el ? { q: q, y: el.scrollTop } : null; }).filter(Boolean), y = HSVIEW.y();
    save(); renderTop();
    function restore() {
      var input = Array.prototype.find.call(document.querySelectorAll('input[data-amove]'), function (el) { return el.dataset.amove === n && el.getClientRects().length; });
      if (input) input.focus({ preventScroll: true });
      positions.forEach(function (p) { var el = document.querySelector(p.q); if (el) el.scrollTop = p.y; });
      HSVIEW.to(0, y);
    }
    restore(); requestAnimationFrame(restore);
  }
  function onDetailClick(e) {
    var m = mon(ui.sel); if (!m) return;
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.abig) { var q = b.dataset.abig.split('|'); H.big(q[0], +q[1]); return; }
    if (b.dataset.monrename) {
      if (m.renameUnlocked) monRename(m);
      return;
    }
    if (b.dataset.insslot) { insPick(m, +b.dataset.insslot); return; }
    if (b.dataset.insx) { if (b.disabled) return; txRun('insX', { u: m.u }, function () { renderTop(); toast(form(m).name + ' 的第 3 个刻印槽开启了！'); }); return; }
    if (b.dataset.ev) {
      var k = b.dataset.ev, d = +b.dataset.d, ev = m.ev[k] || 0, free = m.evFree || 0;
      d = d > 0 ? Math.min(d, free, EV_MAX - ev, EV_TOTAL - evSum(m)) : 0;   // 已分配的学习力不能退回
      if (d > 0) txRun('ev', { u: m.u, k: k, d: d }, function () { renderTop(); });   // 走交易（grow.js）
      return;
    }
    if (b.dataset.lvcap) {
      var nx = capNext(m);
      if (!nx || !(m.lv >= BASE_CAP)) return;
      if ((acc.items[nx.k] || 0) < nx.jade) { toast(itemName(nx.k) + '不够：需要 ' + nx.jade + ' 个。'); return; }
      txRun('lvcap', { u: m.u }, function (res) { renderTop(); toast(form(m).name + ' 的等级上限提高到了 LV' + res.lv + '！现在可以继续喂经验了。'); }); return;
    }
    if (b.dataset.fsw != null) {   // 外观形态：免费切换
      var fi = +b.dataset.fsw, natS = stageOf(SPMAP[m.sid], m.lv);
      if (fi >= natS) delete m.fs; else if (Array.isArray(m.fu) && m.fu.indexOf(fi) >= 0) m.fs = fi; else return;
      save(); renderTop(); return;
    }
    if (b.dataset.monitem) { ui.monItem = b.dataset.monitem; ui.monItemMsg = ''; ui.monItemChoice = null; ui.monItemCount = 1; ui.bagPanel = 'item'; renderBagPanel(); return; }
    if (b.dataset.muse) {
      if (b.disabled || ui.monItemBusy) return;
      var k = b.dataset.muse, ns = b.closest('.mon-item-dialog') && b.closest('.mon-item-dialog').querySelector('[data-mnat]'), choice = ns && ns.value, count = ui.monItemCount || 1;
      if (count > GROW.monItemMax(acc, k, m)) { renderBagPanel(); toast('库存或可用数量已改变，请重新选择数量。'); return; }
      ui.monItemBusy = true; renderBagPanel();
      applyMonItem(k, m, choice, function (r) {
        ui.monItemBusy = false;
        if (ui.bagPanel === 'item' && ui.monItem === k) ui.monItemMsg = r.msg;
        if (r.ok) { ui.monItemChoice = null; ui.monItemCount = 1; renderTop(); } else if (ui.bagPanel === 'item') renderBagPanel();
        toast(r.msg);
      }, count); return;
    }
    if (b.dataset.in != null) {
      var index = +b.dataset.in, t = acc.teams[index];
      if (!t || t.indexOf(m.u) >= 0) return;
      if (t.length >= TEAM_SIZE) {
        ui.teamReplace = { team: index, incoming: m.u, outgoing: null };
        ui.bagPanel = 'replace';
        renderBagPanel();
        return;
      }
      t.push(m.u);
    }
    else if (b.dataset.out != null) { var t2 = acc.teams[+b.dataset.out]; t2.splice(t2.indexOf(m.u), 1); }
    else if (b.dataset.lead != null) { var t3 = acc.teams[+b.dataset.lead]; t3.splice(t3.indexOf(m.u), 1); t3.unshift(m.u); }
    else if (b.dataset.give) {
      var need = expAt(Math.min(capLv(m), m.lv + 1)) - m.exp, amt;
      if (b.dataset.give === 'lv') amt = need; else if (b.dataset.give === 'all') amt = acc.exp; else if (b.dataset.give === 'in') amt = Math.floor(+b.closest('.expbox').querySelector('#exp-in').value) || 0; else amt = +b.dataset.give;
      if (!acc.exp) { ui.expMsg = { u: m.u, t: '经验背包里没有经验了。', bad: 1 }; renderTop(); return; }
      if (amt <= 0) { ui.expMsg = { u: m.u, t: '请输入要分配的经验数量。', bad: 1 }; renderTop(); return; }
      if (amt > acc.exp) { ui.expMsg = { u: m.u, t: '经验不足：经验背包里只有 ' + fmt(acc.exp) + ' 点。', bad: 1 }; renderTop(); return; }
      txRun('feed', { u: m.u, amt: Math.floor(amt) }, function (res) {   // 走交易（grow.js）
        var r = res.g ? gainMsg(res.g) : null; ui.expMsg = { u: m.u, t: r || '已经到等级上限 LV' + capLv(m) + ' 了。', bad: !r };
        renderTop();
      });
      return;
    } else return;
    save(); renderTop();
  }
  function expBox(m) {
    var maxed = atCap(m), cur = m.exp - expAt(m.lv), span = maxed ? 1 : expAt(m.lv + 1) - expAt(m.lv), need = maxed ? 0 : expAt(m.lv + 1) - m.exp;
    var room = expAt(capLv(m)) - m.exp, msg = ui.expMsg && ui.expMsg.u === m.u ? ui.expMsg : null;
    return '<div class="expbox"><div class="exp-head"><h4>经验</h4><span class="hint">经验背包：<b class="blue">' + fmt(acc.exp) + '</b> 点</span></div>' +
      '<div class="exp-bar"><i style="width:' + (maxed ? 100 : Math.min(100, cur / span * 100)) + '%"></i></div>' +
      '<p class="exp-txt">LV' + m.lv + (maxed ? ' · 已达等级上限 LV' + capLv(m) : ' · 本级 ' + fmt(cur) + ' / ' + fmt(span) + ' · 距 LV' + (m.lv + 1) + ' 还需 <b>' + fmt(need) + '</b>') + ' · 累计 ' + fmt(m.exp) + '</p>' +
      (maxed ? '' : '<div class="exp-ctl"><button type="button" class="btn" data-give="lv"' + (acc.exp >= need ? '' : ' disabled') + '>升 1 级（' + fmt(need) + '）</button>' +
        '<button type="button" class="btn ghost" data-give="100"' + (acc.exp >= 100 && room >= 100 ? '' : ' disabled') + '>+100</button>' +
        '<button type="button" class="btn ghost" data-give="all"' + (acc.exp ? '' : ' disabled') + '>全部分配</button>' +
        '<span class="exp-in"><input type="number" id="exp-in" min="1" step="1" max="' + Math.min(acc.exp, room) + '" placeholder="数量" inputmode="numeric" aria-label="分配的经验数量"><button type="button" class="btn primary" data-give="in"' + (acc.exp ? '' : ' disabled') + '>分配</button></span></div>') +
      capBox(m) +
      (msg ? '<p class="exp-msg' + (msg.bad ? ' red' : '') + '">' + esc(msg.t) + '</p>' : '') + '</div>';
  }
  // 达到 70 级以后，经验栏里才出现「等级上限」
  function capBox(m) {
    if (m.lv < BASE_CAP) return '';
    var nx = capNext(m), g = capGem(m), have = nx ? acc.items[nx.k] || 0 : 0;
    return '<div class="cap-box"><b>等级上限 LV' + capLv(m) + '</b>' +
      (nx ? '<span class="hint">' + (CAP_SID[m.sid] ? form(m).name : USE_ITEMS[nx.k].gem + '系精灵') + '可以用「' + itemName(nx.k) + '」解锁更高的等级上限。</span><button type="button" class="btn' + (have >= nx.jade ? ' primary' : '') + '" data-lvcap="1"' + (have >= nx.jade && (acc.items.grail || 0) >= (nx.grail || 0) ? '' : ' disabled') + '>用 ' + nx.jade + ' 个' + itemName(nx.k) + (nx.grail ? ' + ' + nx.grail + ' 个圣杯' : '') + '解锁 LV' + nx.lv + ' 上限</button><span class="hint">' + itemName(nx.k) + '：' + fmt(have) + ' 个</span>'
        : '<span class="hint">' + (g ? '已经解锁到目前的最高上限 LV' + CAP_STEPS[CAP_STEPS.length - 1].lv + '，暂时无法再提高。' : '这只精灵目前最高 LV' + capLv(m) + '。提高等级上限的方法，以后会陆续开放。') + '</span>') + '</div>';
  }
  function flash(t) { var el = document.querySelector('#bag-panel .flash') || document.querySelector('.page:not([hidden]) .flash'); if (el) { el.textContent = t; el.classList.add('red'); } }

  /* ---------- 道具与储存箱 ----------
   * 精灵道具：直接用在某只精灵身上的（USE_ITEMS，kind：nat 改性格，ev 加学习力），在精灵资料里就能调出来用，储存箱里也能用
   * 一般道具：捕捉装置、补药（对战中用）、改名卡、挑战许可
   * 储存箱（主菜单，黄冈秘鉴和社交中间）列出所有道具 */
  var USE_ITEMS = GROW.USE_ITEMS;   // 精灵道具的数据和用法在 js/engine/grow.js（服务器和浏览器共用，2026-10-25）
  var MON_ORDER = ['shipToken', 'cooperStone', 'gneiss', 'crossEssence', 'nameTag', 'formDev', 'earthShard', 'floraJade', 'kbDrop', 'ppAsh', 'ltOrb', 'whFrost', 'moonStone', 'boneDust', 'tgPearl', 'brTwig', 'odoFin', 'fireNote', 'hrDisk', 'evilTouch', 'phLeaf', 'fencArc', 'deathTok', 'ivMoon', 'ivBone', 'ivGlen', 'ivReroll', 'ev50', 'evAny', 'evTagore', 'natAny', 'natRand', 'natTagore', 'evReset', 'fruit1', 'fruit2'], GEN_ORDER = ['trans', 'helmet', 'rename', 'cap1', 'cap2', 'cap3', 'pot1', 'pot2', 'pot200'];
  // 剧情道具：主线里拿到的，不能使用也不会消耗
  var KEY_ITEMS = {
    trans: { name: '精灵翻译器', d: '汉街总部国际A座的情报显示，这个翻译器能凭一己之力考到雅思 6.5 分。这样一来，翻译精灵的语言也一定能行吧……', img: 'translator' },
    helmet: { name: '烟雾保护头盔', d: 'Bttp 用无人机空投下来的头盔，戴上后在浓密的瘴气里也能呼吸、看清路。很容易摔坏。', img: 'helmet' },
    shovel: { name: '小铲子', d: '编钟通讯站的 Jager 上尉翻了半天柜子才找出来的小铲子，取土样正合适。她说用完要还……但好像一直没来要。', img: 'shovel' }
  };
  // 野外采集物：每个区域 2 个采集点，每个点每天 1 次。星砂做加强装置，圣晶石做华为装置。
  var GATHER_ITEMS = {
    g_sand: { name: '星砂', d: '从星球表面收来的矿砂，冶炼坊用来装配加强捕捉装置。', from: '芙罗拉星的丛林和草甸、坎伯兰星的水面、浅水区和深海区、庞贝星的熔岩原', n: 12 },
    g_core: { name: '圣晶石', d: '雷暴和永冻里凝出来的七彩晶石，10 颗可以合成一个华为捕捉装置。', from: '活动「明明教官的试炼」每关每个难度首次通过', n: 1 }
  };
  GATHER_ITEMS.grail = { name: '圣杯', d: '通关一章主线时获得的金色圣杯。精灵 80 级以后，每突破 2 级等级上限，都要用掉 1 个圣杯。', from: '通关每一章主线（之前通关的已补发）', n: 1 };   // 2026-11-01
  GATHER_ITEMS.relPt = { name: '放生点数', d: '放生精灵时获得的点数。稀有度越高的精灵，放生时给的点数越多（异色 ×3）。', from: '精灵一览 · 放生', n: 1 };   // 2026-11-01
  var GATHER_ORDER = ['g_sand', 'g_core', 'grail', 'relPt'];
  // 精灵素材：旅行精灵掉落的叶片，以及合成出来的精元（精元放进神农架 · 精灵保育仓孵化，见 NURSERY）
  var MATS = {
    s2MonTicket: { name: 'S2精灵兑换券', d: 'S2赛季首次达到星耀段位获得' },
    m_lcleaf: { name: '叶子喵的叶片', d: '旅行精灵叶子喵身上掉下来的叶片，还带着一点光。5 片可以在冶炼坊合成叶子喵的精元。' },
    e_odo: { name: '奥多的精元', d: '旧版BOSS奖励中从深海里带回的一团精元。放进神农架 · 精灵保育仓，孵化 8 小时后会诞生一只奥多。', hatch: { sid: 'odo', lv: 1, min: 480 } },
    e_leafcat: { name: '叶子喵的精元', d: '用 5 片叶子喵的叶片凝成的精元。放进神农架 · 精灵保育仓，孵化 8 小时后会诞生一只叶子小小喵。', hatch: { sid: 'leafcat', lv: 1, min: 480 } }
  };
  MATS.snowCrystal = { name: '雪晶石', d: '圣诞堆雪人第三轮成功堆出库珀或库珀菲尔时获得；1个可在活动面板兑换1个雪精怪的精元或100个库珀石。' };
  MATS.e_cooper = { name: '雪精怪的精元', d: '在圣诞堆雪人活动面板用1个雪晶石兑换。放进神农架 · 精灵保育仓，孵化8小时后诞生LV1雪精怪。', hatch: { sid: 'cooper', lv: 1, min: 480 } };
  MATS.e_glen = { name: '格伦的精元', d: '在格伦高地用10个圣诞铃铛与1000个高地的认可兑换。放进神农架 · 精灵保育仓，孵化8小时后诞生LV1格伦。', hatch: { sid: 'glen', lv: 1, min: 480 } };
  MATS.highlandPt = { name: '高地的认可', d: '完成格伦高地世界BOSS的20回合试炼获得，可在莫格伦处兑换格伦的精元、片麻岩和专属天赋重置合剂。' };
  MATS.hotpotPound = { name:'英镑', d:'在王子街用20能量兑换1英镑，用于香巴辣火锅入席和点饮料。' };
  MATS.hotpotApproval = { name:'香巴辣老板的认可', d:'在香巴辣火锅结算时，按已吃完的食材和饮料评分获得。' };
  MATS.vocabCoin = { name:'单词币', d:'在荆楚号学院部每掌握 10 个新单词，随经验奖励一起获得 10 个。' };
  MATS.fertilizer = { name:'肥料', d:'在种植园对一株作物施用一次，收获量增加 50%。种植商店用 1,000 能量购买 10 个。' };
  MATS.e_pluto = { name: '帕努托尔的精元', d: '在先驱之塔的代币商店兑换的精元。放进神农架 · 精灵保育仓，孵化 12 小时后会诞生一只帕努。', hatch: { sid: 'pluto', lv: 1, min: 720 } };
  MATS.m_psac = { name: '蘑菇毒囊', d: '玛西一族身上的毒囊，鼓鼓的，别捏破。1 个加 5 个药草，可以在黄石 · 冶炼坊合成「解毒药剂」。' };   // 2026-10-27
  MATS.m_hfhorn = { name: '赫菲角片', d: '赫菲一系身上掉下来的角片，还带着一点余温。60 片可以在黄石 · 冶炼坊合成「奇声号角」。' };
  MATS.m_sj = { name: '沙姜', d: '长在坎伯兰星深海礁石缝里的沙姜。辰爷说，捣碎了能消肿止痛。' };
  MATS.m_xml = { name: '小米辣', d: '长在坎伯兰星深海礁石缝里的小米辣，光是闻一下眼泪就要出来了。' };
  MATS.m_horn = { name: '奇声号角', d: '用 60 片赫菲角片做成的号角，吹起来声音很奇怪。在坎伯兰星 · 水面的「冥岛」吹响，会引来一只可以捕捉的塞米；和它进入战斗时，号角就会用掉。' };
  MATS.m_mcry = { name: '马亚尔晶体', d: '泰戈尔日常挑战必掉的晶体，凝着马亚尔星系各处的能量。在黄石 · 冶炼坊每 10 个可以换成 10 个任意一种星球特产（芙罗拉玉、不化水滴、火山灰烬、闪电球体、永久冻土）。' };
  MATS.m_cu = { name: '马亚尔煤炭', d: '在芙罗拉星、坎伯兰星的野外挖到的煤炭。可以在荆楚号 · 宜昌的三峡能源核心换成能量。' };
  MATS.m_fe = { name: '马亚尔铁矿', d: '在芙罗拉星、坎伯兰星的野外挖到的铁矿石，比煤炭更值钱。可以在荆楚号 · 宜昌的三峡能源核心换成能量。' };
  // 2026-11-01 圣晶石召唤：当期 UP 精灵和稀有精灵的精元（孵化规则在 grow.js 的 HATCH）
  var SUM_ESS = Object.keys(GROW.HATCH).filter(function (k) { return GROW.HATCH[k].sum; });
  SUM_ESS.forEach(function (k) { var H0 = GROW.HATCH[k], sp0 = SPMAP[H0.sid], n0 = sp0.evo[0].n || sp0.name; MATS[k] = { name: n0 + '的精元', d: (H0.sum === 'up' ? '圣晶石召唤 · 限定精灵的精元。' : '圣晶石召唤获得的稀有精灵精元。') + '放进神农架 · 精灵保育仓，孵化 ' + (H0.min / 60) + ' 小时后会诞生一只' + n0 + '。', hatch: { sid: H0.sid, lv: H0.lv, min: H0.min } }; });
  // 刻印、刻印激活晶片、友情点、召唤代币（js/engine/summon.js）
  var INS_ITEMS = {}, INS_KEYS = Object.keys(SUMMON.INS);
  INS_KEYS.forEach(function (k) {
    var seal = SUMMON.INS[k];
    var source = seal.lim ? (seal.source || '圣晶石召唤') + ' · 限定刻印。' : '常规刻印。';
    INS_ITEMS[k] = { name: seal.name, d: SUMMON.insDesc(k) + '。' + source + '在精灵资料的「刻印」里装备，装备后和那只精灵绑定，只在 PVE 对战中生效。' };
  });
  INS_ITEMS.insChip = { name: '刻印激活晶片', d: '开启一只精灵的第 3 个刻印槽。在精灵资料的「刻印」里使用。圣晶石召唤有 2% 的概率获得。' };
  INS_ITEMS.fPt = { name: '友情点', d: '友情点召唤用的点数。社交里每天可以给每位好友各送一次经验（双方各 200 点，自己每天从送礼最多拿 2000 点）；借用好友的助战精灵，双方各 100 点（每天最多 1000 点）。' };
  INS_ITEMS.sumTok = { name: '召唤代币', d: '每次圣晶石召唤送 10 个，抽到当期 UP 再送 200 个。可以在召唤代币商店兑换圣晶石、UP 精灵的专属道具和限定刻印。' };
  MATS.xmasBell = { name: '圣诞铃铛', d: 'Vanber的圣诞任务奖励，较为稀少，可在Threego的苏格兰杂货铺兑换道具' };
  MATS.xmasCandy = { name: '拐杖糖', d: '完成Vanber的圣诞任务、讨伐鲁普雷希特骑士、格伦高地试炼或圣诞堆雪人获得，可在Threego的苏格兰杂货铺兑换道具' };
  var MAT_ORDER = SUM_ESS.concat(['xmasBell', 'xmasCandy', 'snowCrystal', 'e_cooper', 'highlandPt', 'e_glen', 'hotpotPound', 'hotpotApproval', 'vocabCoin', 'fertilizer', 'm_lcleaf', 'e_leafcat', 'e_pluto', 'e_odo', 'm_psac', 'm_hfhorn', 'm_horn', 'm_mcry', 'm_cu', 'm_fe', 's2MonTicket', 'ctTicket', 'ctShare']);
  // 太空种植园只种药草。min 是成熟分钟，yield 是收获数量。收获时退回种子。
  var SEEDS = GROW.SEEDS;   // 在 js/engine/grow.js

  var CROPS = {
    c_exp: { name: '经验原果', d: '种植经验种子收获的原果，10个可在黄石 · 冶炼坊合成1个成长果实' },
    c_herb: { name: '药草', d: '太空种植园收获的药草。1 份可以在冶炼坊合成一瓶 100hp药水，2 份合成一瓶 200hp药水。' },
    c_rice: { name: '米饭', d: '水稻收获后煮好的米饭，一粒一粒数得清。500 粒可以在冶炼坊盛成一碗饭。' },
    c_flower: { name: '活力花卉', d: '太空种植园收获的蓝色小花，闻一闻就精神了。可以在冶炼坊炼成 pp 药水：3 朵一瓶 10PP、5 朵一瓶 20PP。' },
    c_bowl: { name: '一碗饭', d: '满满一碗香喷喷的米饭。拿到庞贝星的熔岩原，放在一个场景里，说不定会引来爱吃米饭的精灵。' }
  };
  var SEED_ORDER = ['s_herb', 's_flower', 's_exp', 's_rice'];
  var CROP_ORDER = ['c_herb', 'c_flower', 'c_exp', 'c_rice', 'c_bowl'];
  var BAG_ORDER = MON_ORDER.concat(GEN_ORDER);
  /* 储存箱里每个道具的说明，分三栏：简介（是什么）、用途（怎么用、能做什么）、获得方式（2026-10-25 整理） */
  var SPEC_OF = { floraJade: ['芙罗拉星', '玛西露姆、六尾风王、卡莱奥丹', '草', '芙罗拉星的丛林、草甸'], kbDrop: ['坎伯兰星', '坎克托斯、戈耳贡、塞壬', '水', '坎伯兰星的水面、浅水区、深海区'], ppAsh: ['庞贝星', '赫菲斯托、费尔茅斯、冲锋火鸡', '火', '庞贝星的熔岩原、饮火城'], ltOrb: ['莱汀陨石带', '雷公、法拉第', '电', '莱汀陨石带'], whFrost: ['白之星', '霜冻之冠', '冰', '白之星'] };
  var SPEC_EWK = { shipToken: '飞船', floraJade: '草', kbDrop: '水', ppAsh: '火', ltOrb: '电', whFrost: '冰' };
  var ITEM_INFO = {
    // 战斗道具
    cap1: ['最普通的精灵捕捉装置。', '野外对战时在「道具」页投向野生精灵。对方体力越低、身上有异常状态时越容易成功（占用一回合）。', '荆门 · 物资仓储的商城（200 能量）；世界任务「草甸上的奔跑者」、支线「物资仓储」、排位赛季段位奖励也会送。'],
    cap2: ['加强版的捕捉装置。', '野外对战时使用，捕捉成功率是普通装置的 1.5 倍（占用一回合）。', '黄石 · 冶炼坊用星砂 ×50 合成。'],
    cap3: ['华为出品的捕捉装置，从不失手。', '野外对战时使用，必定捕捉成功（占用一回合）。', '黄石 · 冶炼坊用圣晶石 ×10 合成；先驱之塔的代币商店（80 先驱代币）。'],
    pot1: ['一小瓶补药。', '对战中为出战精灵恢复 30% 最大体力（占用一回合）。', '荆门 · 物资仓储的商城（100 能量）；世界任务「林下的蘑菇」。'],
    pot2: ['浓缩过的补药。', '对战中为出战精灵恢复 50% 最大体力（占用一回合）。', '荆门 · 物资仓储的商城（250 能量）。'],
    antidote: ['用蘑菇毒囊和药草调成的解毒药。', '对战中解除出战精灵身上全部的中毒状态，不管叠了几层（占用一回合）。', '黄石 · 冶炼坊用蘑菇毒囊 ×1、药草 ×5 合成。'],
    m_psac: ['玛西一族身上的毒囊，鼓鼓的，别捏破。', '1 个加 5 个药草，在黄石 · 冶炼坊合成「解毒药剂」。', '在野外击败玛西一族，每只有 10% 的概率掉落。'],
    pot100: ['用药草熬成的 hp 药水。', '对战中为出战精灵恢复 100 点体力（占用一回合）。', '黄石 · 冶炼坊用药草 ×1 合成。'],
    pot200: ['用药草熬成的 hp 药水，比 100hp 药水更浓。', '对战中为出战精灵恢复 200 点体力（占用一回合）。', '黄石 · 冶炼坊用药草 ×2 合成。'],
    pp5: ['用活力花卉炼成的蓝色药水。', '对战中为出战精灵的每个技能各恢复 5 点 PP（占用一回合）。', '已停止合成，手里有的照样能用。'],
    pp10: ['用活力花卉炼成的 pp 药水。', '对战中为出战精灵的每个技能各恢复 10 点 PP（占用一回合）。', '黄石 · 冶炼坊用活力花卉 ×3 合成。'],
    pp20: ['用活力花卉炼成的 pp 药水，比 10PP 药水更浓。', '对战中为出战精灵的每个技能各恢复 20 点 PP（占用一回合）。', '黄石 · 冶炼坊用活力花卉 ×5 合成。'],
    pp15: ['用活力花卉炼成的蓝色药水。', '对战中为出战精灵的每个技能各恢复 15 点 PP（占用一回合）。', '已停止合成，手里有的照样能用。'],
    // 精灵培养
    ivReroll: ['一管调配精灵天赋的合剂。', '用在任意一只精灵身上：六项天赋（0~31）全部重新随机，可能更高也可能更低。', '竞技代币商店（200 竞技代币）；先驱之塔的代币商店（400 先驱代币）；Threego的苏格兰杂货铺（3个圣诞铃铛）。'],
    natRand: ['随机重组精灵性格的合剂。', '用在任意一只精灵身上，随机换成另一种性格；连续使用保留最后一次结果。', '圣晶石召唤；Threego的苏格兰杂货铺（10个圣诞铃铛）。'],
    ivMoon: ['小月亮专用的天赋药剂。', '只能用在小月亮一系：六项天赋重新随机，每项掷两次取较高的一次。', '竞技代币商店（100 竞技代币）。'],
    ivBone: ['凶骨专用的天赋药剂。', '只能用在骨刃一系：六项天赋重新随机，每项掷两次取较高的一次。', '竞技代币商店（100 竞技代币）。'],
    natAny: ['一粒能改变精灵脾气的胶囊。', '用在任意一只精灵身上，把性格改成你指定的性格。', '先驱之塔的代币商店（2,000 先驱代币）。'],
    natTagore: ['泰戈尔专用的性格药剂。', '用在泰戈尔一系（小胖虎、胖虎也可以），把性格改成你指定的性格。', '首次击败困难难度的泰戈尔得 3 个；泰戈尔日常挑战（普通、困难）有机会掉落。'],
    ev50: ['一管小份的学习力合剂。', '用在任意一只精灵身上，增加 50 点可分配学习力，再在精灵资料里自己分配（学习力总量有上限）。', '明明代币抽奖。'],
    evAny: ['一管学习力合剂。', '用在任意一只精灵身上，增加 100 点可分配学习力，再在精灵资料里自己分配（学习力总量有上限）。', '竞技代币商店（100 竞技代币）；先驱之塔的代币商店（150 先驱代币）；BOSS 日常挑战、明明代币抽奖（每逢 4 的倍数的奖池）、排位赛季段位奖励。'],
    evTagore: ['泰戈尔专用的学习力合剂。', '用在泰戈尔一系，增加 100 点可分配学习力。', '泰戈尔日常挑战有机会掉落。'],
    evReset: ['把学习力退回去的胶囊。', '用在一只精灵身上，已经分配的学习力全部退回「可分配学习力」，可以重新分配。', '竞技代币商店（80 竞技代币）；先驱之塔的代币商店（200 先驱代币）。'],
    fruit1: ['一颗饱满的果子。', '用在一只精灵身上，直接增加经验（每颗 = 精灵等级 × 100）。到了等级上限就不能用。', '竞技代币商店（30 竞技代币）；黄石 · 冶炼坊用经验原果 ×10 合成；Threego的苏格兰杂货铺（20 拐杖糖）。'],
    fruit2: ['长得特别快的果子。', '用在一只精灵身上，直接增加经验（每颗 = 精灵等级 × 250）。到了等级上限就不能用。', '竞技代币商店（60 竞技代币）；先驱之塔的代币商店（60 先驱代币）；明明代币抽奖；Threego的苏格兰杂货铺（50 拐杖糖）。'],
    nameTag: ['给精灵使用的命名牌。', '消耗 1 张，对选中的个体永久解锁无限次免费改名；在基础信息中点击名字旁的小羽毛改名，留空可恢复默认名。', '黄石 · 冶炼坊用圣晶石 ×5 合成；荆门 · 商城用 20000 能量购买。'],
    formDev: ['用圣晶石和星砂做成的小装置。', '用在一只精灵身上，永久解锁一个它长到过的更小形态的外观；之后在精灵资料的「外观形态」里随时免费切换。只改外观。', '黄石 · 冶炼坊用圣晶石 ×6、星砂 ×300 合成；圣诞活动 · Threego的苏格兰杂货铺兑换'],
    earthShard: ['出发前从地球上带来的元素结晶，带着家乡的气息。', '每 100 个让三只初始精灵（叶粒之果、水臂领主、涅槃方头一系）领悟一个还没领悟的隐藏技能；三只初始精灵、幻境叶果、幽冥水臂、小月亮与骨刃一系到LV70后，用地球元素突破等级上限，每次500个，LV80后另需圣杯。', '黄冈 · 学院部的支线「隐藏技能」奖励 1,000 个；地球日常挑战；友情点召唤；Threego的苏格兰杂货铺用拐杖糖兑换。'],
    moonStone: ['一块映着新月微光的石头。', '每100个让小月亮一系领悟一个隐藏技能；等级上限突破使用地球元素，每次500个，LV80后另需圣杯。', '竞技代币商店（2 竞技代币）。'],
    boneDust: ['泛着幽光的骨粉，摸上去凉凉的。', '每100个让骨刃一系领悟一个隐藏技能；等级上限突破使用地球元素，每次500个，LV80后另需圣杯。', '竞技代币商店（2 竞技代币）。'],
    tgPearl: ['泰戈尔一声虎啸凝成的珠子。', '每 100 个让泰戈尔一系领悟一个隐藏技能；到 LV70 后也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。', '首次击败困难难度的泰戈尔得 80 个；泰戈尔日常挑战每次 15 / 30 / 50 个（简单 / 普通 / 困难）。'],
    brTwig: ['从荒芜体内的古代除草程序里提取出的一小瓶药剂。', '每 100 个让荒芜一系领悟一个隐藏技能；到 LV70 后也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。', '首次击败普通难度的荒芜得 40 个、困难难度得 80 个；荒芜日常挑战每次 15 / 30 / 50 个（简单 / 普通 / 困难）。'],
    snowCrystal: ['冰雪汇聚的晶石', '1个兑换1个雪精怪的精元或100个库珀石', '圣诞堆雪人 · 第三轮堆出库珀或库珀菲尔'],
    e_cooper: ['雪精怪的精元', '精灵保育仓孵化8小时后获得LV1雪精怪', '圣诞堆雪人 · 雪晶石兑换'],
    highlandPt: ['高地之王对实力的认可', '在莫格伦处兑换格伦的精元、片麻岩与专属天赋重置合剂', '格伦高地 · 完成世界BOSS试炼'],
    hotpotPound: ['在爱丁堡使用的英镑。', '香巴辣火锅每位收取 24 英镑，任选一杯饮料加收 3 英镑。', '地球 · 爱丁堡 · 王子街，用 20 能量兑换 1 英镑。'],
    hotpotApproval: ['香巴辣老板给食客的用餐纪念。', '在香巴辣火锅兑换茶叶蛋、瑞士卷、福州鱼丸摆件和火锅桌子。', '地球 · 爱丁堡 · 香巴辣火锅，按全桌吃完的食材与饮料得分结算。'],
    e_glen: ['格伦的精元', '放进神农架 · 精灵保育仓，8小时后孵化出LV1格伦', '格伦高地 · 莫格伦兑换（10铃铛和1000认可）'],
    evilTouch: ['邪恶水臂一系的专属培养道具', '每100个领悟一个隐藏技能；等级上限突破改用地球元素，每次500个，LV80后另需圣杯', '12月6日起在召唤代币商店兑换：100代币换100个'],
    phLeaf: ['叶粒魔种一系的专属培养道具', '每100个领悟一个隐藏技能；等级上限突破改用地球元素，每次500个，LV80后另需圣杯', '召唤代币商店兑换：100代币换100个，精灵暂时绝版后仍可兑换'],
    shipToken: ['飞船研发的机械精灵的培养凭证', '100个解锁至高之盾一系的一个隐藏技能；每次突破等级上限需要500个，LV80后另需圣杯', '飞船精灵挑战（日常挑战），简单 / 普通 / 困难分别掉落8–12 / 16–24 / 30–45个'],
    cooperStone: ['雪精怪一系的专属培养道具', '每100个解锁一个隐藏技能；等级上限突破使用永久冻土', '圣诞堆雪人 · 1个雪晶石兑换100个'],
    gneiss: ['格伦高地的层状岩石', '每100个解锁格伦一系的一个隐藏技能，每次突破等级上限需500个', '格伦高地 · 莫格伦兑换（1个高地的认可换5个）'],
    ivGlen: ['格伦一系专用的天赋合剂', '每项天赋随机两次，取较高值', '格伦高地 · 莫格伦兑换（200认可）'],
    xmasBell: ['Vanber准备的稀有圣诞铃铛', '在Threego的苏格兰杂货铺兑换道具', '圣诞活动 · Vanber的圣诞礼物'],
    xmasCandy: ['红白相间的圣诞拐杖糖', '在Threego的苏格兰杂货铺兑换道具或能量', '圣诞活动 · Vanber的圣诞礼物；Threego的苏格兰杂货铺；圣诞仙境 · 讨伐鲁普雷希特骑士；格伦高地 · 高地之王试炼'],
    crossEssence: ['凝聚着海伦娜星能量的十字精粹', '每100个解锁巴洛或巴利一系的一个隐藏技能，LV75、LV80突破各需500个', '击败圣诞城堡的野生精灵，每只掉落1–6个；Threego的苏格兰杂货铺可用1个拐杖糖兑换1个'],
    fireNote: ['凝聚烈焰的音符', '每100个让克莱一系领悟一个隐藏技能，也用于突破等级上限', '普通 / 困难难度首次击败分别获得40 / 80个；日常挑战每次15 / 30 / 50个（简单 / 普通 / 困难）'],
    odoFin: ['从深海的奥多亚克身上脱落的古老鳍甲。', '每 100 个让奥多亚克一系领悟一个隐藏技能；到 LV70 后也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。', '首次击败普通难度的奥多亚克得 40 个、困难难度得 80 个；奥多亚克日常挑战每次 15 / 30 / 50 个（简单 / 普通 / 困难）。'],
    hrDisk: ['盘面上的星点会自己转动的小星盘。', '每 100 个让幽灵鱼一系（幽灵鱼、哈蒙德、哈尔达蒙）领悟一个隐藏技能。', '击败野外随机出现的幽灵鱼，每只掉落 50–70 个。'],
    deathTok: ['先驱之塔死神留下的代币。', '1 颗让帕努托尔一系领悟一个隐藏技能；在先驱之塔的代币商店兑换「帕努托尔的精元」也要 1 颗。', '击败先驱之塔第 60 层的死神「帕努托尔」获得，一个账号最多 3 颗。'],
    mmEye: ['雷明灯一系的专属结晶。', '每 100 个让雷明灯一系领悟一个隐藏技能。', '明明代币抽奖：从第 5 个奖池起，每逢 5 的倍数的奖池里有 50 个。'],
    // 材料
    g_sand: ['从星球表面收来的矿砂。', '黄石 · 冶炼坊用来合成加强捕捉装置（2 个一个）和形态切换装置。', '各星球野外的采集点，每个点每天 1 次、每次 12 个；瘴气驱逐战的全服里程碑奖励。'],
    g_core: ['雷暴和永冻里凝出来的核。', '黄石 · 冶炼坊用来合成华为捕捉装置（4 个一个）和形态切换装置。', '活动「明明教官的试炼」每关每个难度首次通过；芙罗拉星挑战路线累计星数奖励；瘴气驱逐战的全服里程碑奖励；明明代币抽奖。'],
    s_herb: ['绿色的药草籽。', '在恩施 · 太空种植园种下，8 小时后收获药草 ×40–60；收获时有 20% 的概率掉落 1 颗药草种子。', '恩施 · 生态舱的种植商店（100 能量）；第一次在芙罗拉星的丛林或草甸采集送 4 颗；支线「伟大的种植园」。'],
    s_flower: ['蓝色的花籽。', '在恩施 · 太空种植园种下，8 小时后收获活力花卉 ×40–60；收获时有 20% 的概率掉落 1 颗活力花种子。', '恩施 · 生态舱的种植商店（100 能量）。'],
    s_exp: ['蕴藏成长能量的种子', '在太空种植园种下，8小时后收获经验原果 ×40–60；收获时有20%概率返还1颗经验种子', '种植园 · 种植商店：100能量 / 颗'],
    s_rice: ['芙罗拉星野外的稻种。', '在恩施 · 太空种植园种下，12 小时后收获米饭 ×250，种子会退回来。', '在芙罗拉星击败野生精灵时有 10% 的概率掉落。'],
    c_exp: ['种植园收获的经验原果', '黄石 · 冶炼坊用10个合成1个成长果实', '在种植园种下经验种子，8小时后收获'],
    c_herb: ['太空种植园收获的药草。', '黄石 · 冶炼坊用 1 份合成 100hp药水、2 份合成 200hp药水。', '在太空种植园种药草种子收获。'],
    c_flower: ['太空种植园收获的蓝色小花，闻一闻就精神了。', '黄石 · 冶炼坊炼成 pp 药水：3 朵一瓶 10PP、5 朵一瓶 20PP，大的更划算。', '在太空种植园种活力花种子收获。'],
    c_rice: ['水稻收获后煮好的米饭，一粒一粒数得清。', '黄石 · 冶炼坊用 500 粒盛成一碗饭。', '在太空种植园种水稻种子收获。'],
    c_bowl: ['满满一碗香喷喷的米饭。', '进入庞贝星 · 熔岩原，在想放的场景里点「放下一碗饭」。之后这个场景刷新精灵时有 2% 的概率是稀有的米饭火鸡；捕捉或击败它之后，这碗饭就被吃掉了。', '黄石 · 冶炼坊用米饭 ×500 合成。'],
    m_lcleaf: ['旅行精灵叶子喵身上掉下来的叶片，还带着一点光。', '每 2 片让叶子喵一系领悟一个隐藏技能；5 片可以在黄石 · 冶炼坊合成叶子喵的精元。', '击败旅行精灵叶子喵时有 50% 的概率掉落。'],
    e_leafcat: ['用叶子喵的叶片凝成的精元。', '放进神农架 · 精灵保育仓，孵化 8 小时后诞生一只叶子小小喵。', '黄石 · 冶炼坊用叶子喵的叶片 ×5 合成。'],
    e_pluto: ['帕努托尔的精元。', '放进神农架 · 精灵保育仓，孵化 12 小时后诞生一只帕努。', '先驱之塔的代币商店（3,000 先驱代币 + 1 颗死神代币）。'],
    e_odo: ['从深海里带回来的一团精元。', '放进神农架 · 精灵保育仓，孵化 8 小时后诞生一只奥多。', '旧版BOSS奖励；现版本首次击败普通难度直接获得LV10奥多。'],
    e_leiming: ['雷明灯的精元。', '放进神农架 · 精灵保育仓，孵化 8 小时后诞生一只雷明灯，有 10% 的概率是异色。', '明明代币抽奖：第 10、30、50、70……个奖池里各有 1 个。'],
    m_hfhorn: ['赫菲一系身上掉下来的角片，还带着一点余温。', '60 片在黄石 · 冶炼坊合成「奇声号角」。', '在庞贝星击败野生的赫菲一系，每只掉落 3–6 片；航行日志的「冥岛的歌声」每天可以领 12–15 片。'],
    m_horn: ['用赫菲角片做成的号角，吹起来声音很奇怪。', '在坎伯兰星 · 水面的「冥岛」吹响，会引来一只可以捕捉的塞米；和它进入战斗时号角就会用掉。', '黄石 · 冶炼坊用赫菲角片 ×60 合成。'],
    m_mcry: ['凝着马亚尔星系各处能量的晶体。', '在黄石 · 冶炼坊的「特产互换」里，每 10 个换成 10 个任意一种星球特产（芙罗拉玉、不化水滴、火山灰烬、闪电球体、永久冻土）。', '每个BOSS每档难度首次击败（简单 100、普通 200、困难 400）；BOSS 日常挑战每次掉落；深渊潜底。'],
    m_cu: ['在野外挖到的马亚尔煤炭。', '在荆楚号 · 宜昌的三峡能源核心换成能量（每块 150 能量，每天有上限）。', '芙罗拉星、坎伯兰星野外的矿点，每处每天挖 1 次（要挖矿钻头）。'],
    m_fe: ['在野外挖到的马亚尔铁矿石，比煤炭更值钱。', '在荆楚号 · 宜昌的三峡能源核心换成能量（每块 250 能量，每天有上限）。', '芙罗拉星、坎伯兰星野外的矿点，每处每天挖 1 次（要挖矿钻头）。'],
    mmTok: ['活动「明明教官的试炼」的代币。', '在全息作战场地或航行日志里抽奖：10 个抽一次，100 个十连。', '通过活动「明明教官的试炼」的关卡（首次通过另有奖励）；明明代币抽奖里也能抽到；读完活动任务「明明教官的试炼」送 500 个。'],
    ctShare: ['第一届做题大王争霸赛所有参赛选手的纪念。', '在储存箱里使用：选一位好友，送 Ta 一只 LV10 的尖盔虫和 200 个花剑圆弧（对方会收到邮件）。', '参加做题大王争霸赛，通过邮件发放。'],
    ctTicket: ['第一届做题大王争霸赛的参赛奖励。', '在储存箱里使用：1 张兑换一只 LV10 的战斗系精灵「尖盔虫」，同时获得 200 个花剑圆弧（解锁它的隐藏技能用）。', '参加做题大王争霸赛，比赛结束后按名次发放。'],
    // 其他
    rename: ['一张可以重写名字的卡片。', '点右上角的名字，在菜单里使用，修改做题家名字（最多 ' + NAME_MAX + ' 个字）。', '荆门 · 物资仓储的商城（1,000 能量）。'],
    permit: ['用于参加日常挑战。', '日常挑战获胜后消耗 1 枚。', '每 12 小时自动恢复 1 枚，最多同时持有 ' + PVE.PERMIT.max + ' 枚。'],
    trans: ['汉街总部国际A座的情报显示，这个翻译器能凭一己之力考到雅思 6.5 分。', '剧情道具：戴上后能听懂精灵说的话。不能使用，也不会消耗。', '主线剧情里获得。'],
    helmet: ['Bttp 用无人机空投下来的头盔，很容易摔坏。', '剧情道具：戴上后在浓密的瘴气里也能呼吸、看清路。不能使用，也不会消耗。', '主线剧情里获得。']
  };
  Object.keys(SPEC_OF).forEach(function (k) {
    var P = SPEC_OF[k];
    ITEM_INFO[k] = [P[0] + '的特产。',
      '每 100 个让' + P[1] + '一系（进化前的形态也可以）领悟一个还没领悟的隐藏技能；' + P[2] + '系精灵到 LV70 后，也可以用它解锁更高的等级上限。',
      P[3] + '的野外场景里每天有机会捡到 1~3 个；' + P[2] + '系日常挑战；先驱之塔的代币商店（10 先驱代币）；明明代币抽奖' + (k === 'floraJade' ? '；荒芜日常挑战、瘴气驱逐战的全服里程碑奖励、芙罗拉星挑战路线累计星数奖励' : k === 'kbDrop' ? '；奥多亚克日常挑战' : '') + '；友情点召唤；Threego的苏格兰杂货铺用拐杖糖兑换；也可以在黄石 · 冶炼坊用别的特产互换。'];
  });
  function itemInfo(k) { var x = ITEM_INFO[k]; return x ? { intro: x[0], use: x[1], get: x[2] } : null; }
  // 形态切换装置还能解锁的形态：已经长到过、比原本形态小、还没解锁过的
  function formOpts(m) { return GROW.formOpts(m); }
  // 精灵资料里的「形态」：解锁过形态的精灵，在原本形态和解锁的形态之间免费切换
  function formSwitchHTML(m) {
    var s = SPMAP[m.sid], nat = stageOf(s, m.lv), cur = shownStage(m), fu = (Array.isArray(m.fu) ? m.fu : []).filter(function (i) { return i < nat; });
    if (!fu.length) return '';
    var list = [nat].concat(fu.slice().sort());
    return '<div class="fsw"><b>外观形态</b>' + list.map(function (i) { return '<button type="button" class="btn' + (i === cur ? ' primary' : '') + '" data-fsw="' + i + '"' + (i === cur ? ' disabled' : '') + '>' + esc(formLabel(s, i)) + (i === nat ? '（原本）' : '') + '</button>'; }).join('') + '<span class="hint">随时免费切换，只改外观</span></div>';
  }
  function itemFits(k, m) { return GROW.itemFits(k, m); }
  function jadeMoves(m) { return GROW.jadeMoves(m); }
  // 把精灵道具用在 m 身上；nat 是性格药剂要改成的性格。返回 { ok, msg }
  function applyMonItem(k, m, nat, done, count) {   // 走交易（js/engine/grow.js 的 mitem）：服务器先算、本机重放；done({ ok, msg })
    if (!m) { done({ ok: false, msg: '先选一只精灵。' }); return; }
    var it = USE_ITEMS[k];
    if (!it || !(acc.items[k] > 0)) { done({ ok: false, msg: '没有这个道具了。' }); return; }
    txRun('mitem', { u: m.u, k: k, nat: nat == null ? null : String(nat), n: count === undefined ? 1 : count }, function (res) {
      if (res.g && REW.collect) REW.gains.push({ u: res.g.u, lv0: res.g.lv0, exp0: res.g.exp0, amt: res.g.amt });
      if (res.g) renderTitle();
      done({ ok: true, msg: res.g ? (res.n > 1 ? '使用了' + it.name + ' ×' + res.cost + '。' : '') + gainMsg(res.g) : res.msg });
    }, function (err) { done({ ok: false, msg: err }); });
  }
  // 精灵资料里的「精灵道具」：只列出能用在这只精灵身上、手里有的
  /* ---------- 刻印（2026-11-01）：规则在 js/engine/summon.js ---------- */
  function insIc(k) { return H.itemIcon(k); }
  function insHTML(m, readOnly) {
    var R = Array.isArray(m.ins) ? m.ins : [];
    return '<div class="ins-box"><div class="ins-head"><h4>刻印</h4><span class="hint">只在 PVE 对战中生效 · 装备后和这只精灵绑定，不能取下</span></div><div class="ins-slots">' + [0, 1, 2].map(function (i) {
      var k = R[i], I = k && SUMMON.INS[k], op = SUMMON.slotOpen(m, i);
      if (!op) return '<div class="ins-slot lock"><b>槽位 ' + (i + 1) + '</b><span>🔒 ' + SUMMON.slotLock(m, i) + '</span>' + (!readOnly && i === 2 ? '<button type="button" class="btn" data-insx="1"' + ((acc.items.insChip || 0) > 0 ? '' : ' disabled title="还没有刻印激活晶片"') + '>开启（刻印激活晶片 ' + (acc.items.insChip || 0) + '）</button>' : '') + '</div>';
      if (readOnly) return '<div class="ins-slot' + (I ? ' on' + (I.lim ? ' lim' : '') : ' empty') + '">' + (I ? '<span class="ins-ic">' + insIc(k) + '</span><span class="ins-t"><b>' + esc(I.name) + '</b><small>' + esc(SUMMON.insDesc(k)) + '</small></span>' : '<b>槽位 ' + (i + 1) + '</b><span>未装备刻印</span>') + '</div>';
      if (I) return '<button type="button" class="ins-slot on' + (I.lim ? ' lim' : '') + '" data-insslot="' + i + '"><span class="ins-ic">' + insIc(k) + '</span><span class="ins-t"><b>' + esc(I.name) + '</b><small>' + esc(SUMMON.insDesc(k)) + '</small></span><span class="ins-chg">更换</span></button>';
      return '<button type="button" class="ins-slot empty" data-insslot="' + i + '"><b>槽位 ' + (i + 1) + '</b><span>＋ 装备刻印</span></button>';
    }).join('') + '</div></div>';
  }
  function insPick(m, i) {
    var have = INS_KEYS.filter(function (k) { return (acc.items[k] || 0) > 0; }), old = Array.isArray(m.ins) ? m.ins[i] : null;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'ins-dlg';
    d.innerHTML = '<div class="soc-box ins-pick" role="dialog" aria-modal="true" aria-label="装备刻印"><span class="tape l"></span><span class="tape r"></span><span class="step">刻印 · 槽位 ' + (i + 1) + '</span><h2>给' + esc(form(m).name) + '装备刻印</h2>' +
      '<p class="hint">装备后刻印就和这只精灵绑定了，不能取下，也不能给别的精灵用。' + (old ? '这个槽位现在的「' + esc(SUMMON.INS[old].name) + '」会被替换掉（消失）。' : '') + '</p>' +
      (have.length ? '<div class="ins-list">' + have.map(function (k) { var I = SUMMON.INS[k]; return '<button type="button" class="ins-opt' + (I.lim ? ' lim' : '') + '" data-inspick="' + k + '"><span class="ins-ic">' + insIc(k) + '</span><span class="ins-t"><b>' + esc(I.name) + ' <small>×' + acc.items[k] + '</small></b><small>' + esc(SUMMON.insDesc(k)) + '</small></span></button>'; }).join('') + '</div>'
        : '<p class="empty-note">还没有刻印。可以在荆楚号的「召唤」里抽到。</p>') +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-insx2="1">取消</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-insx2]')) { d.remove(); return; }
      var b = e.target.closest('[data-inspick]'); if (!b) return;
      var k = b.dataset.inspick;
      if (!b.classList.contains('armed')) { [].forEach.call(d.querySelectorAll('.ins-opt.armed'), function (x) { x.classList.remove('armed'); }); b.classList.add('armed'); b.querySelector('.ins-t b').insertAdjacentHTML('beforeend', '<em class="ins-ok"> · 再点一次确认装备</em>'); return; }
      d.remove();
      txRun('ins', { u: m.u, i: i, k: k }, function () { renderTop(); toast(form(m).name + ' 装备了「' + SUMMON.INS[k].name + '」！'); });
    });
  }
  function monItemUseHTML(k, m) {
    var it = USE_ITEMS[k], label = '', options = [];
    if (it.kind === 'jade') { label = '优先领悟'; options = jadeMoves(m).map(function (n) { return { v: n, n: n }; }); }
    else if (it.kind === 'form') { label = '优先解锁'; options = formOpts(m).map(function (x) { return { v: x.i, n: x.n }; }); }
    else if (it.kind === 'nat') { label = '新的性格'; options = NAT_KEYS.filter(function (n) { return n !== m.nat; }).map(function (n) { return { v: n, n: n + '（' + natText(n) + '）' }; }); }
    return options.length ? '<label class="shop-choice">' + label + '<select data-mnat="1" aria-label="' + label + '">' + options.map(function (o) { return '<option value="' + esc(o.v) + '">' + esc(o.n) + '</option>'; }).join('') + '</select></label>' : '';
  }
  function monItemBatchHTML() {
    return '<div class="shop-quantity-head"><label for="mon-item-quantity">使用数量</label><output data-mon-item-count></output></div><input type="range" id="mon-item-quantity" data-mon-item-range min="1" max="1" value="1" step="1" aria-describedby="mon-item-consume mon-item-effect"><div class="shop-range-ends"><button type="button" data-mon-item-min>1 个</button><button type="button" data-mon-item-max></button></div><ul class="shop-costs" id="mon-item-consume" data-mon-item-consume></ul><p id="mon-item-effect" class="shop-output" data-mon-item-effect></p>';
  }
  function updateMonItemBatch(d, m) {
    var k = ui.monItem, it = USE_ITEMS[k], q = GROW.monItemPreview(acc, k, m, ui.monItemCount || 1), range = d.querySelector('[data-mon-item-range]'), unit = it.kind === 'jade' ? it.cost : 1;
    ui.monItemCount = q.n || 1; range.min = unit; range.step = unit; range.max = Math.max(1, q.max) * unit; range.value = ui.monItemCount * unit; range.disabled = q.max < 2 || !!ui.monItemBusy;
    range.style.setProperty('--shop-fill', (q.max > 1 ? (ui.monItemCount - 1) / (q.max - 1) * 100 : 0) + '%'); range.setAttribute('aria-valuetext', q.cost + '个，最多' + q.max * unit + '个');
    d.querySelector('[data-mon-item-count]').textContent = fmt(q.cost) + ' 个';
    var max = d.querySelector('[data-mon-item-max]'); max.textContent = '最多 ' + fmt(q.max * unit) + ' 个'; max.disabled = !q.max || !!ui.monItemBusy;
    var min = d.querySelector('[data-mon-item-min]'); min.textContent = unit + ' 个'; min.disabled = !q.max || !!ui.monItemBusy;
    d.querySelector('[data-mon-item-consume]').innerHTML = '<li><span>消耗' + esc(it.name) + '</span><b>' + fmt(q.cost) + ' 个</b><small>持有 ' + fmt(acc.items[k] || 0) + ' 个</small></li>';
    var note = q.exp ? '增加 ' + fmt(q.exp) + ' 经验，预计达到 LV' + q.lv : q.ev ? '增加 ' + q.ev + ' 点可分配学习力' : it.kind === 'jade' ? '每 ' + unit + ' 个领悟一个隐藏技能，优先领悟所选技能。' : it.kind === 'form' ? '每个解锁一个形态，优先解锁所选形态。' : ['iv', 'iv2', 'natRand'].indexOf(it.kind) >= 0 ? '使用多个时，保留最后一个的随机结果。' : '最多使用 1 个。';
    if (!q.max) note = !(acc.items[k] > 0) ? '这个道具已用完。' : it.kind === 'exp' ? '已到等级上限。' : it.kind === 'ev' ? '学习力已满。' : it.kind === 'jade' ? (jadeMoves(m).length ? '材料不足，需要 ' + unit + ' 个。' : '隐藏技能已全部领悟。') : it.kind === 'form' ? '没有可以解锁的形态。' : it.kind === 'nameTag' ? '已解锁免费改名。' : '没有已分配的学习力。';
    d.querySelector('[data-mon-item-effect]').textContent = note;
    d.querySelector('[data-muse]').disabled = !q.max || !!ui.monItemBusy;
    d.querySelector('[data-muse]').textContent = ui.monItemBusy ? '正在使用……' : '确认使用';
    var select = d.querySelector('[data-mnat]'); if (select) select.disabled = !q.max || !!ui.monItemBusy;
  }
  function monItemsHTML(m) {
    var ks = MON_ORDER.concat(['m_lcleaf']).filter(function (k) { return acc.items[k] > 0 && itemFits(k, m); });
    if (!ks.length) return '';
    return '<div class="md-items"><h4>精灵道具 <span class="hint">点击道具查看详情并使用</span></h4><div class="md-item-grid">' + ks.map(function (k) {
      return '<button type="button" class="md-item-tile" data-monitem="' + k + '" aria-haspopup="dialog"><span class="md-item-icon">' + H.itemIcon(k) + '</span><b>' + esc(USE_ITEMS[k].name) + '</b><small>×' + fmt(acc.items[k]) + '</small></button>';
    }).join('') + '</div></div>';
  }
  function growText(min) { return min >= 60 && min % 60 === 0 ? (min / 60) + ' 小时' : min + ' 分钟'; }
  function itemRecord(k) { return INS_ITEMS[k] || ITEMS[k] || USE_ITEMS[k] || SHOP_X[k] || KEY_ITEMS[k] || GATHER_ITEMS[k] || SEEDS[k] || CROPS[k] || MATS[k]; }
  function itemName(k) { if (k === 'energy') return '能量'; var it = itemRecord(k); return it ? it.name : k; }
  function evRoom(m) { return GROW.evRoom(m); }
  /* 储存箱分类（2026-10-19 整理）：精灵培养 / 战斗道具 / 材料 / 其他，每类下面再分小组；每个道具都带图标 */
  function ibGroups(wk) {
    var byKind = function (kinds) { return MON_ORDER.filter(function (k) { return USE_ITEMS[k] && kinds.indexOf(USE_ITEMS[k].kind) >= 0; }); };
    var listed = ['e_cooper', 'e_glen', 'm_lcleaf', 'e_leafcat', 'e_pluto', 'e_odo'].concat(SUM_ESS);
    var evt = MAT_ORDER.filter(function (k) { return listed.indexOf(k) < 0; });
    return [
      { id: 'mon', n: '精灵培养', subs: [['特产 · 隐藏技能与等级上限', byKind(['jade'])], ['性格 · 天赋 · 学习力', byKind(['nat', 'natRand', 'iv', 'iv2', 'ev', 'evreset'])], ['经验', byKind(['exp'])], ['形态与命名', byKind(['form', 'nameTag'])]] },
      { id: 'battle', n: '战斗道具', subs: [['捕捉装置', ['cap1', 'cap2', 'cap3']], ['hp药水', ['pot100', 'pot200']], ['PP 药水', ['pp10', 'pp20', 'pp5', 'pp15']], ['解毒药剂', ['antidote']]] },
      { id: 'mat', n: '材料', subs: [['采集物', GATHER_ORDER], ['种子', SEED_ORDER], ['作物', CROP_ORDER], ['精灵素材与精元', listed], ['活动道具', evt]] },
      { id: 'ins', n: '刻印', subs: [['常规刻印', SUMMON.INS_NORMAL1.concat(SUMMON.INS_NORMAL2)], ['限定刻印', INS_KEYS.filter(function (k) { return SUMMON.INS[k].lim; })], ['刻印激活晶片', ['insChip']]] },
      { id: 'other', n: '其他', subs: [['召唤', ['sumTok', 'fPt']], ['功能道具', ['rename', 'auto'].concat(wk ? ['permit'] : [])], ['剧情道具', Object.keys(KEY_ITEMS)]] }
    ];
  }
  function storageIcon(k) {
    var img = KEY_ITEMS[k] && KEY_ITEMS[k].img && ITEM_IMG[KEY_ITEMS[k].img];
    return img ? '<img class="it-ic" src="' + img + '" alt="">' : H.itemIcon(k);
  }
  function storageImages() {
    var wk = weeklyOpen(), srcs = new Set(htmlImages(itemsHTML()).concat(HSWARDROBE.images(acc))), keys = new Set();
    ibGroups(wk).forEach(function (group) {
      group.subs.forEach(function (sub) {
        sub[1].forEach(function (k) { if (acc.items[k] > 0 || (k === 'permit' && wk)) keys.add(k); });
      });
    });
    keys.forEach(function (k) {
      htmlImages(storageIcon(k)).forEach(function (src) { srcs.add(src); });
      if (USE_ITEMS[k] && USE_ITEMS[k].kind) acc.mons.forEach(function (m) {
        if (itemFits(k, m)) srcs.add(form(m).img);
      });
    });
    return Array.from(srcs);
  }
  function itemsHTML() {
    var wk = weeklyOpen(), pn = wk ? permits() : 0, G = ibGroups(wk);
    var owned = function (k) { return k === 'permit' ? wk : acc.items[k] > 0; };
    var keysOf = function (g) { var out = []; g.subs.forEach(function (sb) { sb[1].forEach(function (k) { if (owned(k) && out.indexOf(k) < 0) out.push(k); }); }); return out; };
    var allKeys = []; G.forEach(function (g) { keysOf(g).forEach(function (k) { if (allKeys.indexOf(k) < 0) allKeys.push(k); }); });
    if (ui.itSel && allKeys.indexOf(ui.itSel) < 0) ui.itSel = null;
    var tab = ui.itTab || 'all', wear = tab === 'wardrobe';
    var keys = tab === 'all' ? allKeys : keysOf(G.filter(function (g) { return g.id === tab; })[0] || G[0]);
    var size = ui.itPageSize || 12, pages = Math.max(1, Math.ceil(keys.length / size));
    ui.itPage = Math.max(0, Math.min(pages - 1, ui.itPage || 0));
    var cell = function (k) {
      var ic = storageIcon(k);
      var n = k === 'permit' ? pn + '/' + PERMIT.max : KEY_ITEMS[k] ? '' : '×' + fmt(acc.items[k]);
      return '<button type="button" class="ib-it' + (ui.itSel === k ? ' sel' : '') + '" data-itsel="' + k + '"><span class="ib-ic">' + ic + '</span><b>' + (k === 'permit' ? '挑战许可' : itemName(k)) + '</b>' + (n ? '<span class="cnt">' + n + '</span>' : '') + '</button>';
    };
    var tabs = [{ id: 'all', n: '全部', c: allKeys.length }].concat(G.map(function (g) {
      return { id: g.id, n: g.n, c: keysOf(g).length };
    }), { id: 'wardrobe', n: '玩家装扮' });
    var content = wear ? HSWARDROBE.chooser(acc) :
      '<div class="ib-grid" aria-label="道具列表">' + (keys.length ? keys.slice(ui.itPage * size, (ui.itPage + 1) * size).map(cell).join('') : '<p class="empty-note">' + (tab === 'all' ? '储存箱是空的。' : '这一类还没有道具。') + '</p>') + '</div>' +
      '<nav class="storage-pages" aria-label="道具翻页"><button type="button" class="btn ghost" data-itpage="-1" aria-label="上一页"' + (ui.itPage ? '' : ' disabled') + '>‹</button><span role="status" aria-live="polite">' + (ui.itPage + 1) + ' / ' + pages + '</span><button type="button" class="btn ghost" data-itpage="1" aria-label="下一页"' + (ui.itPage < pages - 1 ? '' : ' disabled') + '>›</button></nav>';
    var html = '<div class="storage-page" style="--storage-cols:' + (ui.itCols || 3) + ';--storage-rows:' + (ui.itRows || 4) + '">' +
      HSWARDROBE.preview(acc, WARDROBE.outfit(acc), true) + '<section class="itembox"><div class="storage-toolbar"><span class="storage-energy"><img src="images/items/energy.png" alt="">能量 <b>' + fmt(acc.energy) + '</b></span><div class="ib-tabs" role="tablist" aria-label="道具分类">' +
      tabs.map(function (t) {
        return '<button type="button" role="tab" class="ib-tab' + (tab === t.id ? ' on' : '') + '" data-ittab="' + t.id + '" aria-selected="' + (tab === t.id) + '">' + t.n + (t.c == null ? '' : ' <small>' + t.c + '</small>') + '</button>';
      }).join('') + '</div></div>' + content + '</section></div>';
    var k = ui.itSel;
    if (k) {
      var it = USE_ITEMS[k] && USE_ITEMS[k].kind ? USE_ITEMS[k] : null, inf = itemInfo(k), act = '', body = '';
      if (k === 'permit') act = '<p class="hint">当前 ' + pn + ' 枚 · ' + permitNext() + '</p><button type="button" class="btn" data-itgo="weekly">去日常挑战</button>';
      else if (k === 'rename') act = '<button type="button" class="btn primary" data-ituse="rename">使用改名卡</button>';
      else if (k === 'ctShare') act = '<button type="button" class="btn primary" data-ituse="ctShare">分享给好友</button>';
      else if (k === 'ctTicket') act = '<button type="button" class="btn primary" data-ituse="ctTicket">兑换尖盔虫（LV10）+ 200 花剑圆弧</button>';
      else if (k === 'hotpotPound' || k === 'hotpotApproval') act = '<button type="button" class="btn" data-itgo="' + (k === 'hotpotPound' ? 'princes' : 'hotpot') + '">' + (k === 'hotpotPound' ? '前往王子街' : '前往兑换摆件') + '</button>';
      else if (k === 'fertilizer') act = '<button type="button" class="btn" data-itgo="seedshop">去种植商店</button>';
      else if (KEY_ITEMS[k] && KEY_ITEMS[k].img && ITEM_IMG[KEY_ITEMS[k].img]) act = '<img class="ib-big" src="' + ITEM_IMG[KEY_ITEMS[k].img] + '" alt="">';
      else if (SEEDS[k]) act = GROW.SEED_SHOP.indexOf(k) >= 0 ? '<button type="button" class="btn" data-itgo="seedshop">去种植商店</button>' : '';
      else if (it) {
        var mons = acc.mons.filter(function (m) { return itemFits(k, m); }).sort(function (a, b) { return b.lv - a.lv; });
        if (!mons.some(function (m) { return m.u === ui.itTarget; })) ui.itTarget = mons.length ? mons[0].u : null;
        var tm = mon(ui.itTarget);
        act = (mons.length ? '<h5 class="ib-act-h">使用</h5>' + '<div class="it-step"><b>1. 选择精灵</b><div class="it-mons">' + mons.map(function (m) {
          var f = form(m), sub = it.kind === 'nameTag' ? (m.renameUnlocked ? '已解锁免费改名' : '使用后永久免费改名') : it.kind === 'jade' ? (jadeMoves(m).length ? '还有 ' + jadeMoves(m).length + ' 个隐藏技能可领悟' : '隐藏技能已全部领悟') : it.kind === 'form' ? (formOpts(m).length ? '还能解锁 ' + formOpts(m).length + ' 个形态' : '没有可以解锁的形态') : it.kind === 'nat' ? '性格 ' + m.nat : it.kind === 'exp' ? (atCap(m) ? '已到等级上限' : '可得 ' + fmt(m.lv * it.rate) + ' 经验') : it.kind === 'evreset' ? '已分配 ' + evSum(m) + ' 点' : it.kind === 'iv' || it.kind === 'iv2' ? '天赋合计 ' + (ivOf(m) ? STAT_KEYS.reduce(function (a, x) { return a + m.iv[x]; }, 0) : '？') : '可再加 ' + evRoom(m) + ' 点';
          return '<label class="it-mon' + (m.u === ui.itTarget ? ' on' : '') + '"><input type="radio" name="it-t" value="' + m.u + '"' + (m.u === ui.itTarget ? ' checked' : '') + '><img src="' + f.img + '" alt=""><span><b>' + esc(f.name) + '</b><small>LV' + m.lv + ' · ' + sub + '</small></span></label>';
        }).join('') + '</div></div>' +
          (it.kind === 'nameTag' ? '<p class="hint">消耗 1 张命名牌，只为选中的这个个体永久解锁免费改名。解锁后在基础信息中点击名字旁的小羽毛改名。</p>' : it.kind === 'jade' ? (tm && jadeMoves(tm).length ? '<div class="it-step"><b>2. 选择隐藏技能</b><select id="it-nat" aria-label="要领悟的隐藏技能">' + jadeMoves(tm).map(function (n) { return '<option value="' + n + '">' + n + '（' + esc(LEARN[n] ? '原本要' + LEARN[n] : '原本 LV50 习得') + '）</option>'; }).join('') + '</select></div>' : '') + '<p class="hint">一次消耗 ' + it.cost + ' 个，你现在有 ' + acc.items[k] + ' 个。</p>'
            : it.kind === 'form' ? (tm && formOpts(tm).length ? '<div class="it-step"><b>2. 选择要解锁的形态</b><select id="it-nat" aria-label="要解锁的形态">' + formOpts(tm).map(function (x) { return '<option value="' + x.i + '">' + esc(x.n) + '</option>'; }).join('') + '</select></div>' : '') + '<p class="hint">给这只精灵永久解锁一个形态，之后在精灵资料里随时免费切换。只改外观，数值和技能都不变。</p>'
            : it.kind === 'nat' ? '<div class="it-step"><b>2. 选择性格</b><select id="it-nat" aria-label="新的性格">' + NAT_KEYS.map(function (n) { var cur = tm && tm.nat === n, pick = ui.itNat && (!tm || ui.itNat !== tm.nat) ? ui.itNat : NAT_KEYS.filter(function (x) { return !tm || x !== tm.nat; })[0]; return '<option value="' + n + '"' + (pick === n ? ' selected' : '') + (cur ? ' disabled' : '') + '>' + n + '（' + natText(n) + '）' + (cur ? ' · 当前' : '') + '</option>'; }).join('') + '</select></div>'
            : it.kind === 'iv' || it.kind === 'iv2' ? '<p class="hint">' + (tm && ivOf(tm) ? esc(form(tm).name) + ' 现在的天赋：' + STAT_KEYS.map(function (x) { return BASE_NAME[x] + ' ' + tm.iv[x]; }).join('，') + '。' : '') + '</p>'
            : it.kind === 'natRand' ? '<p class="hint">' + (tm ? esc(form(tm).name) + ' 现在是「' + tm.nat + '」性格，用了之后会随机变成另一种性格。' : '') + '</p>'
            : it.kind === 'exp' ? '<p class="hint">' + (tm ? esc(form(tm).name) + ' 现在 LV' + tm.lv + '，吃一颗得到 ' + fmt(tm.lv * it.rate) + ' 点经验。' : '') + '</p>'
            : '<p class="hint">' + (tm ? esc(form(tm).name) + ' 学习力：已分配 ' + evSum(tm) + '，可分配 ' + (tm.evFree || 0) + '，还能再加 ' + evRoom(tm) + ' 点。' : '') + '</p>') +
          '<button type="button" class="btn primary" data-ituse="' + k + '"' + ((it.kind === 'nameTag' && (!tm || tm.renameUnlocked)) || (it.kind === 'jade' && (!tm || !jadeMoves(tm).length || acc.items[k] < it.cost)) || (it.kind === 'form' && (!tm || !formOpts(tm).length)) || (it.kind === 'ev' && tm && !evRoom(tm)) || (it.kind === 'exp' && tm && atCap(tm)) || (it.kind === 'evreset' && tm && !evSum(tm)) ? ' disabled' : '') + '>使用 ' + (it.cost || 1) + ' 个' + itemName(k) + '</button>'
          : '<p class="hint red">' + esc(it.none || '你还没有能用这个道具的精灵（' + (it.sids || [it.sid]).filter(function (x) { return SPMAP[x]; }).map(function (x) { return SPMAP[x].name; }).join('、') + '一系）。') + '</p>');
      }
      else if (MATS[k] && MATS[k].hatch) act = '<button type="button" class="btn" data-itgo="nursery">去精灵保育仓</button>';
      if (SUMMON.INS[k] || k === 'insChip') act = '<button type="button" class="btn" data-itgo="store">去精灵仓库装备</button>';
      else if (k === 'sumTok' || k === 'fPt') act = '<button type="button" class="btn" data-itgo="summon">去召唤</button>';
      var dsc = (INS_ITEMS[k] && INS_ITEMS[k].d) || (ITEMS[k] && ITEMS[k].d) || (USE_ITEMS[k] && USE_ITEMS[k].d) || (KEY_ITEMS[k] && KEY_ITEMS[k].d) || (GATHER_ITEMS[k] && GATHER_ITEMS[k].d) || (SEEDS[k] && SEEDS[k].d) || (CROPS[k] && CROPS[k].d) || (MATS[k] && MATS[k].d) || '';
      body = (inf ? '<dl class="ib-info"><div><dt>简介</dt><dd>' + esc(inf.intro) + '</dd></div><div><dt>用途</dt><dd>' + esc(inf.use) + '</dd></div><div><dt>获得方式</dt><dd>' + esc(inf.get) + '</dd></div></dl>' : '<p>' + esc(dsc) + '</p>') +
        (act ? '<div class="ib-act">' + act + '</div>' : '');
      html += '<div class="soc-dlg ib-dialog"><div class="soc-box ib-dialog-box" role="dialog" aria-modal="true" aria-label="' + esc(itemName(k)) + '"><div class="ib-detail"><h4><span class="ib-ic">' + (KEY_ITEMS[k] && KEY_ITEMS[k].img && ITEM_IMG[KEY_ITEMS[k].img] ? '' : H.itemIcon(k)) + '</span>' + (k === 'permit' ? '挑战许可' : itemName(k)) + (k !== 'permit' ? ' <small class="cnt">×' + fmt(acc.items[k] || 0) + '</small>' : '') + '</h4>' + body + (ui.itMsg ? '<p class="exp-msg">' + esc(ui.itMsg) + '</p>' : '') + '</div><div class="soc-foot"><button type="button" class="btn primary" data-itclose="1">关闭</button></div></div></div>';
    }
    else if (ui.itMsg) html += '<div class="soc-dlg ib-dialog"><div class="soc-box ib-dialog-box" role="dialog" aria-modal="true" aria-label="使用结果"><p class="exp-msg">' + esc(ui.itMsg) + '</p><div class="soc-foot"><button type="button" class="btn primary" data-itclose="1">关闭</button></div></div></div>';
    return html;
  }
  function renderItems() {
    $('pg-items').innerHTML = itemsHTML();
  }
  function closeItemDetail() {
    var key = ui.itSel; ui.itSel = null; ui.itMsg = ''; renderItems();
    var button = key && $('pg-items').querySelector('[data-itsel="' + key + '"]'); if (button) button.focus();
  }
  function monRename(m) {
    var old = $('mon-rename-dlg'); if (old) old.remove();
    var d = document.createElement('div'); d.id = 'mon-rename-dlg'; d.className = 'soc-dlg';
    d.innerHTML = '<form class="soc-box" role="dialog" aria-modal="true" aria-label="精灵改名" style="max-width:380px"><h2>精灵改名</h2><input data-newname="1" value="' + esc(m.nickname || '') + '" aria-label="精灵的新名字" autocomplete="off"><p class="hint">已永久解锁，改名免费且不限次数。最多 ' + GROW.MON_NAME_MAX + ' 个字，留空恢复默认名。</p><p class="hint red" data-nameerr="1" role="alert"></p><div class="soc-foot"><button type="button" class="btn ghost" data-namecancel="1">取消</button><button type="submit" class="btn primary">保存</button></div></form>';
    document.body.appendChild(d);
    var inp = d.querySelector('input'), submit = d.querySelector('[type="submit"]'), busy = false;
    inp.focus(); inp.select();
    function close() { if (!busy) { d.remove(); var trigger = document.querySelector('[data-monrename]'); if (trigger) trigger.focus(); } }
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-namecancel]')) close(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    d.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); if (busy) return;
      busy = true; submit.disabled = true;
      txRun('monRename', { u: m.u, name: inp.value }, function (r) {
        busy = false; d.remove(); renderTop(); toast(r.msg);
        var trigger = document.querySelector('[data-monrename]'); if (trigger) trigger.focus();
      }, function (err) { busy = false; submit.disabled = false; d.querySelector('[data-nameerr]').textContent = err; });
    });
  }
  function teamRename(i) {
    var old = $('tren-dlg'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'tren-dlg';
    d.innerHTML = '<form class="soc-box" role="dialog" aria-modal="true" aria-label="配队改名" style="max-width:380px"><span class="step">配队改名</span><h2>' + esc(tName(i)) + '</h2>' +
      '<input id="tren-in" maxlength="10" placeholder="' + TEAM_NAME0[i] + '" value="' + esc(acc.tNames && acc.tNames[i] || '') + '" aria-label="新名字"><p class="hint">最多 10 个字，留空恢复默认名字。</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-trenx="1">取消</button><button type="submit" class="btn primary">保存</button></div></form>';
    document.body.appendChild(d);
    var inp = $('tren-in'); inp.focus(); inp.select();
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-trenx]')) d.remove(); });
    d.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = inp.value.replace(/[<>]/g, '').trim().slice(0, 10);
      var contentErr = CONTENT.error(v, '配队名字');
      if (contentErr) { toast(contentErr); return; }
      if (!acc.tNames) acc.tNames = [];
      acc.tNames[i] = v || null; if (!acc.tNames.some(function (x) { return x; })) delete acc.tNames;
      save(); d.remove(); renderBag(); renderRes && renderRes(); toast(v ? '配队改名为「' + v + '」' : '已恢复默认名字');
    });
  }
  function useBagItem(k) {
    if (k === 'rename') { setTimeout(function () { renaming = true; openPersonal(); }, 0); return; }   // 等这次点击处理完再打开名字菜单，免得被「点别处关闭」立刻关上
    if (k === 'ctShare') { ctShareDlg(); return; }
    if (k === 'ctTicket') { txRun('ctRedeem', {}, function () { ui.itMsg = ''; ui.itSel = null; renderItems(); toast('兑换成功！获得 LV10 尖盔虫和 200 个花剑圆弧。'); }); return; }
    var sel = $('it-nat');
    applyMonItem(k, mon(ui.itTarget), sel && sel.value, function (r) {
      ui.itMsg = r.msg; if (r.ok) ui.itNat = null;
      renderItems(); if (r.ok) toast(r.msg);
    });
  }

  /* ---------- 精灵背包 ---------- */
  function bagMoveCard(m, name, i, readOnly) {
    var odoF = !readOnly && m.sid === 'odo' && ui.odoF && ui.odoF.u === m.u ? ui.odoF.f : '';
    var mv = M[odoMoveAs(name, odoF)] || M[name];
    if (!mv) return '<div class="bag-skill empty-note">未装备技能</div>';
    return '<' + (readOnly ? 'article' : 'button type="button"') + ' class="bag-skill" style="--skill-color:' + TYPE_COLOR[mv.type] + '"' + (readOnly ? '' : ' data-bag-skill="' + i + '" aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown" aria-label="' + esc(mv.name) + '，轻触查看技能信息，长按拖动排序，Alt加方向键调整顺序"') + '>' +
      '<span class="mn">' + esc(mv.name) + '</span><span class="pp">PP ' + mv.pp + '</span><span class="t2">' + tchip(mv.type) + '<span class="mv-kind">' + mv.cat + '</span><span class="mv-power">威力 ' + (mv.power || '—') + '</span></span>' +
      '<span class="md">' + esc(mv.d) + (mv.pri ? ' · 先制 +' + mv.pri : '') + '</span></' + (readOnly ? 'article' : 'button') + '>';
  }
  function bagStatParts(m, k, mode) {
    var b = SPMAP[m.sid].base[k], iv = ivOf(m), base = calcStat(b, k, m.lv, 0);
    var talent = calcStat(b, k, m.lv, iv ? iv[k] : null) - base, ev = Math.floor(((m.ev && m.ev[k]) || 0) / 10);
    var trained = fullStat(b, k, m.lv, m.ev, m.nat, iv), nature = trained - base - talent - ev;
    var bm = { hp: trained, maxhp: trained, stats: {} }; bm.stats[k] = trained;
    if (mode === 'pve') SUMMON.insApply(bm, m);
    var value = k === 'hp' ? bm.maxhp : bm.stats[k];
    return { value: value, base: base, talent: talent, ev: ev, nature: nature, ins: value - trained };
  }
  function bagStats(m, readOnly) {
    var iv = ivOf(m), free = m.evFree || 0, sum = evSum(m), s = SPMAP[m.sid], modeDefault = 'pve';
    return '<section class="bag-stats" data-stat-mode="' + modeDefault + '"><div class="bag-stat-top"><div class="bag-stat-modes" role="group" aria-label="能力显示规则">' + ['pve', 'pvp'].map(function (mode) {
      return '<button type="button" data-stat-mode-pick="' + mode + '" aria-pressed="' + (mode === modeDefault) + '">' + mode.toUpperCase() + '能力</button>';
    }).join('') + '</div><span class="bag-stat-nature">性格 · ' + esc(m.nat) + ' <small>' + esc(natText(m.nat)) + '</small></span></div>' + ['pve', 'pvp'].map(function (mode) {
      return '<div data-stat-view="' + mode + '"' + (mode === modeDefault ? '' : ' hidden') + '><div class="bag-stat-subhead"><p class="bag-stat-note">' + (mode === 'pve' ? '计入当前已生效的刻印加成' : '不计刻印加成；平衡模式按其专属规则') + '</p>' + talentsHTML(m, false) + '</div><div class="bag-stat-grid">' + STAT_KEYS.map(function (k) {
        var p = bagStatParts(m, k, mode), nm = natureMult(m.nat, k), name = BASE_NAME[k], parts = [['基础值', p.base], ['天赋加成', p.talent], ['学习力加成', p.ev], ['性格修正', p.nature], ['刻印加成', p.ins]];
        var equation = name + ' ' + p.value + ' = ' + parts.filter(function (x, i) { return i === 0 || x[1]; }).map(function (x, i) { return (i ? (x[1] < 0 ? '− ' : '+ ') : '') + x[0] + ' ' + Math.abs(x[1]); }).join(' ');
        return '<article class="bag-stat-card"><header><button type="button" class="bag-stat-number' + (nm > 1 ? ' up' : nm < 1 ? ' dn' : '') + '" data-stat-info="' + k + '" aria-label="' + name + ' ' + p.value + '，查看组成"><span>' + name + '</span> <strong>' + p.value + '</strong></button><small class="bag-stat-meta"><span>种族值 ' + s.base[k] + '</span><span>天赋 ' + (iv ? iv[k] : '？') + '</span></small></header><template><b>' + name + ' · ' + mode.toUpperCase() + '能力</b><p class="stat-equation">' + equation + '</p><dl>' + parts.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + (x[1] > 0 ? '+' : x[1] < 0 ? '−' : '') + Math.abs(x[1]) + '</dd></div>'; }).join('') + '</dl><small>LV' + m.lv + '；天赋按当前等级折算，学习力每10点加1，性格修正包含向下取整。</small></template></article>';
      }).join('') + '</div></div>';
    }).join('') + '<footer class="bag-stat-footer"><span>可分配学习力 <b>' + free + '</b></span><span>已分配学习力 <b>' + sum + '/' + EV_TOTAL + '</b></span>' + (readOnly ? '' : '<button type="button" class="btn" data-ev-panel="1">分配学习力</button>') + '</footer></section>';
  }
  var statInfoAnchor = null;
  function closeStatInfo() {
    var pop = $('bag-stat-tooltip'); if (pop) pop.remove();
    if (statInfoAnchor) statInfoAnchor.removeAttribute('aria-describedby'); statInfoAnchor = null;
  }
  function showStatInfo(button) {
    closeStatInfo();
    var template = button.closest('.bag-stat-card').querySelector('template'), pop = document.createElement('div');
    pop.id = 'bag-stat-tooltip'; pop.className = 'bag-stat-tooltip'; pop.setAttribute('role', 'tooltip'); pop.innerHTML = template.innerHTML;
    document.body.appendChild(pop); statInfoAnchor = button; button.setAttribute('aria-describedby', pop.id);
    var r = button.getBoundingClientRect(), box = pop.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight;
    pop.style.left = Math.max(8, Math.min(r.left, w - box.width - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(r.bottom + 6 + box.height <= h - 8 ? r.bottom + 6 : r.top - box.height - 6, h - box.height - 8)) + 'px';
  }
  document.addEventListener('pointerover', function (e) { var b = e.target.closest('[data-stat-info]'); if (b && e.pointerType === 'mouse' && b !== statInfoAnchor) showStatInfo(b); });
  document.addEventListener('pointerout', function (e) { var b = e.target.closest('[data-stat-info]'); if (b && !b.contains(e.relatedTarget)) closeStatInfo(); });
  document.addEventListener('focusin', function (e) { if (e.target.matches('[data-stat-info]')) showStatInfo(e.target); });
  document.addEventListener('focusout', function (e) { if (e.target.matches('[data-stat-info]')) closeStatInfo(); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-stat-mode-pick]'), stats = b && b.closest('.bag-stats');
    if (stats) {
      closeStatInfo(); var modeDefault = b.dataset.statModePick; stats.dataset.statMode = modeDefault;
      stats.querySelectorAll('[data-stat-mode-pick]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
      stats.querySelectorAll('[data-stat-view]').forEach(function (x) { x.hidden = x.dataset.statView !== modeDefault; });
      return;
    }
    b = e.target.closest('[data-stat-info]'); if (b) showStatInfo(b); else closeStatInfo();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeStatInfo(); });
  document.addEventListener('scroll', closeStatInfo, true); window.addEventListener('resize', closeStatInfo);
  function evDraftTotal() { return STAT_KEYS.reduce(function (n, k) { return n + ((ui.evDraft && ui.evDraft[k]) || 0); }, 0); }
  function evDraftRoom(m, k) { return Math.max(0, Math.min(EV_MAX - ((m.ev && m.ev[k]) || 0), (m.evFree || 0) - evDraftTotal() + (ui.evDraft[k] || 0), EV_TOTAL - evSum(m) - evDraftTotal() + (ui.evDraft[k] || 0))); }
  function updateEvDraft(d, m) {
    var n = evDraftTotal();
    STAT_KEYS.forEach(function (k) {
      var row = d.querySelector('[data-ev-row="' + k + '"]'), val = ui.evDraft[k] || 0, old = (m.ev && m.ev[k]) || 0, max = evDraftRoom(m, k);
      row.querySelectorAll('input').forEach(function (inp) { inp.max = max; inp.value = val; inp.disabled = !!ui.evBusy; });
      row.querySelector('[data-ev-preview]').textContent = (old + val) + '/' + EV_MAX;
      row.querySelectorAll('button').forEach(function (b) { b.disabled = ui.evBusy || (b.dataset.evAdjust === 'zero' ? !val : val >= max); });
    });
    d.querySelector('[data-ev-remaining]').textContent = '可分配学习力 ' + ((m.evFree || 0) - n) + ' · 已分配学习力 ' + (evSum(m) + n) + '/' + EV_TOTAL + ' · 本次分配 ' + n;
    d.querySelector('[data-ev-confirm]').disabled = !!ui.evBusy || !n;
    d.querySelector('[data-ev-status]').textContent = ui.evBusy ? '正在保存……' : ui.evMsg || '';
  }
  function lifeHTML(m, stage) {
    var isWiki = stage != null, skills = isWiki ? LIFE.skills(m, stage) : m.life || LIFE.skills(m);
    return '<div class="life-skills">' + Object.keys(LIFE.SKILLS).filter(function (key) { return skills[key]; }).map(function (key) {
      var info = LIFE.SKILLS[key], n = skills[key];
      var detail = key === 'luck' ? '派驻冶炼房或种植园时，每批冶炼产出或每块田的收获有 ' + n * 10 + '% 概率翻倍。' :
        info.detail + (LIFE.ranked(key) ? ' +' + n * 10 + '%' : '');
      return '<article class="life-skill"><span aria-hidden="true">' + info.icon + '</span><div><b>' + LIFE.name(key, n) + '</b><p>' +
        detail + (LIFE.ranked(key) && isWiki ? '（部分个体等级不同）' : '') + '</p></div></article>';
    }).join('') + '</div>';
  }
  function publicMonProfile(m, tab) {
    var s = m && SPMAP[m.sid]; if (!s) return '<p class="hint">没有这只精灵的资料。</p>';
    var f = form(m), tabs = [['base', '基础信息'], ['stats', '能力'], ['moves', '技能'], ['life', '生活技能'], ['ins', '刻印']], body = '';
    if (tab === 'stats') body = bagStats(m, true);
    else if (tab === 'ins') body = insHTML(m, true);
    else if (tab === 'life') body = lifeHTML(m);
    else if (tab === 'moves') {
      var cards = ''; for (var i = 0; i < 4; i++) cards += i < m.moves.length ? bagMoveCard(m, m.moves[i], i, true) : '<div class="bag-skill empty-note">未装备技能</div>';
      var ability = s.ability || {};
      body = '<section class="bag-current-skills"><div class="bag-ability"><p><b>特性 · ' + esc(ability.n || '暂无') + '</b> ' + esc(ability.d || '') + '</p>' + (ability.extra ? '<p>' + esc(ability.extra) + '</p>' : '') + (m.emblem && EMBLEMS[m.sid] ? '<p><b>纹章 · ' + esc(EMBLEMS[m.sid].m) + '</b> ' + esc(EMBLEMS[m.sid].d) + '</p>' : '') + '</div><div class="bag-skill-grid">' + cards + '</div></section>';
    } else {
      tab = 'base';
      body = '<section class="bag-basic"><div class="d-head"><div class="d-art"><img src="' + f.img + '" alt="' + esc(f.name) + '"></div><div><h3>' + (f.no ? '<span class="dexno">No.' + esc(f.no) + '</span>' : '') + esc(f.name) + (m.shiny ? '<span class="shiny-tag">异色</span>' : '') + '</h3><p><span class="lvbig">LV' + m.lv + '</span> ' + tchips(s.types) + '</p><p class="hint">' + esc(stageLabel(s, f.stage)) + ' · 等级上限 LV' + ACC.capLv(m) + '</p>' + (m.nickname ? '<p class="hint">种族：' + esc(f.speciesName) + '</p>' : '') + (m.got ? '<p class="hint">获得于 ' + new Date(m.got).toLocaleDateString('zh-CN') + '</p>' : '') + '</div></div>' + evoLine(m) + '<p class="bag-mon-lore">' + esc(f.d || s.lore || '暂无介绍。') + '</p></section>';
    }
    return '<header class="bag-detail-head"><h2 class="sec">精灵资料 <small>只读</small></h2><button type="button" class="btn ghost" data-card-detail-close>关闭</button></header><nav class="bag-detail-tabs" role="tablist" aria-label="精灵资料">' + tabs.map(function (t) { return '<button type="button" role="tab" data-public-mon-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</nav><div class="bag-detail-body">' + body + '</div>';
  }
  function profileAvailable() { return page === 'bag' || (page === 'store' && ui.storePanel === 'detail'); }
  function profileHost() { return page === 'store' ? $('store-detail') : $('pg-bag'); }
  function renderProfile() { if (page === 'store') renderStore(); else renderBag(); }
  function profileListen(type, handler, options) { ['pg-bag', 'pg-store'].forEach(function (id) { $(id).addEventListener(type, handler, options); }); }
  function bagDetail(m, store) {
    var tabs = [['base', '基础信息'], ['stats', '能力'], ['moves', '当前技能'], ['life', '生活技能'], ['ins', '刻印'], ['items', '道具使用']];
    var tab = (store ? ui.storeDetailTab : ui.detailTab) || 'base', content = '<p class="empty-note">从左边选择精灵，或点击空位添加。</p>';
    if (m) {
      var source = document.createElement('div'); source.innerHTML = monDetail(m);
      var section = function (key) { var el = source.querySelector('[data-mdfold="' + key + '"] .mdf-body'); return el ? el.innerHTML : ''; };
      if (tab === 'base') {
        var head = source.querySelector('.d-head');
        var lore = form(m).d || SPMAP[m.sid].lore || '';
        head.querySelectorAll('.formdesc, .placeholder-note').forEach(function (el) { el.remove(); });
        var evolution = head.querySelector('.evo-line'); if (evolution) evolution.remove();
        var note = head.querySelector('.hint'); if (note && !store) note.textContent = stageLabel(SPMAP[m.sid], form(m).stage) + ' · ' + (acc.teams[acc.active][0] === m.u ? '当前配队首发' : '当前配队');
        var actions = source.querySelector('.d-actions'); if (actions) actions.classList.add('bag-mon-actions');
        content = '<section class="bag-basic">' + head.outerHTML + (evolution ? evolution.outerHTML : '') + '<p class="bag-mon-lore">' + esc(lore || '暂无介绍。') + '</p>' + (store ? (actions ? actions.outerHTML : '') : '<div class="bag-mon-actions">' + (acc.teams[acc.active][0] === m.u ? '' : '<button type="button" class="btn ghost" data-lead="' + acc.active + '">设为首发</button>') + '<button type="button" class="btn ghost" data-out="' + acc.active + '">移出配队</button></div>') + '</section>';
      } else if (tab === 'moves') {
        var cards = ''; for (var i = 0; i < 4; i++) cards += i < m.moves.length ? bagMoveCard(m, m.moves[i], i) : '<div class="bag-skill empty-note">未装备技能</div>';
        content = '<section class="bag-current-skills"><div class="bag-ability">' + section('trait') + '</div><div class="bag-skill-grid">' + cards + '</div><button type="button" class="btn" data-move-panel="1">更换技能</button></section>';
      } else if (tab === 'stats') content = bagStats(m);
      else if (tab === 'life') content = lifeHTML(m);
      else content = section(tab) || '<p class="empty-note">暂无可用道具。</p>';
    }
    return '<header class="bag-detail-head"><h2 class="sec">精灵资料</h2><div class="profile-head-actions"><button type="button" class="btn ghost" data-exp-panel="1"' + ((store ? !!m : acc.teams[acc.active].length) ? '' : ' disabled') + '>分配经验</button>' + (store ? '<button type="button" class="btn ghost" data-collection-close="1">关闭</button>' : '') + '</div></header>' +
      '<nav class="bag-detail-tabs" role="tablist" aria-label="精灵资料">' + tabs.map(function (t) { return '<button type="button" role="tab" data-detail-tab="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav><div class="bag-detail-body' + (store ? ' collection-dialog-body' : '') + '">' + content + '</div>';
  }
  function renderBag() {
    var el = $('pg-bag');
    while (acc.teams.length < TEAM_N + (acc.teamX | 0)) acc.teams.push([]);
    var t = acc.teams[acc.active];
    if (t.indexOf(ui.sel) < 0) ui.sel = t.length ? t[0] : null;
    var body = '';
    for (var k = 0; k < TEAM_SIZE; k++) {
      var m = mon(t[k]);
      body += '<li>' + (m ? '<button type="button" class="slot filled' + (ui.sel === m.u ? ' sel' : '') + '" data-u="' + m.u + '" aria-pressed="' + (ui.sel === m.u) + '">' + (k === 0 ? '<span class="lead">首发</span>' : '') + monCard(m) + '</button>' : '<button type="button" class="slot addslot" data-pickt="' + acc.active + '"><span class="plus">＋</span>添加精灵</button>') + '</li>';
    }
    el.innerHTML = monsTabs('bag') + '<div class="bag-workspace"><section class="current-team teambox active"><div class="team-head"><h3>' + esc(tName(acc.active)) + '</h3><span class="cnt">' + t.length + ' / 5</span><button type="button" class="tm-ren" data-tren="' + acc.active + '" aria-label="配队改名">✎</button></div><ol class="bag tbag" data-team="' + acc.active + '">' + body + '</ol><footer class="bag-team-footer"><button type="button" class="btn" data-team-panel="1">切换配队</button></footer></section><article class="bag-detail" id="bag-detail">' + bagDetail(mon(ui.sel)) + '</article></div>';
    if (ui.bagPanel) renderBagPanel();
  }
  function closeBagPanel() {
    var kind = ui.bagPanel, replacement = ui.teamReplace;
    ui.bagPanel = null;
    ui.teamReplace = null;
    var d = $('bag-panel'); if (d) d.remove();
    if (profileAvailable() && kind) { var selector = { teams: '[data-team-panel]', exp: '[data-exp-panel]', moves: '[data-move-panel]', pick: '[data-pickt]', ev: '[data-ev-panel]', skill: '[data-bag-skill="' + ui.skillIdx + '"]', item: '[data-monitem="' + ui.monItem + '"]', replace: replacement && '[data-in="' + replacement.team + '"]' }[kind], trigger = selector && profileHost().querySelector(selector); if (!trigger && kind === 'item') trigger = profileHost().querySelector('[data-monitem], [data-detail-tab="items"]'); if (trigger) trigger.focus({ preventScroll: true }); }
  }
  function renderBagPanel() {
    var kind = ui.bagPanel; if (!kind || !profileAvailable()) { closeBagPanel(); return; }
    var title = '', content = '', footer = '', m = mon(ui.sel), t = acc.teams[acc.active];
    if (kind === 'teams') {
      title = '切换配队';
      content = '<div class="bag-team-options">' + acc.teams.map(function (team, i) {
        var slots = ''; for (var k = 0; k < TEAM_SIZE; k++) { var mm = mon(team[k]); slots += mm ? '<span><img src="' + form(mm).img + '" alt=""><small>' + esc(form(mm).name) + '</small></span>' : '<span class="empty-note">空位</span>'; }
        return '<button type="button" class="bag-team-option' + (ui.teamChoice === i ? ' on' : '') + '" data-team-choice="' + i + '" aria-pressed="' + (ui.teamChoice === i) + '"><b>' + esc(tName(i)) + (i === acc.active ? ' · 当前配队' : '') + '</b><span class="bag-team-preview">' + slots + '</span></button>';
      }).join('') + '</div>' + teamLockHTML();
      footer = '<button type="button" class="btn primary" data-team-apply="1"' + (ui.teamChoice == null || ui.teamChoice === acc.active || !acc.teams[ui.teamChoice] || !acc.teams[ui.teamChoice].length ? ' disabled' : '') + '>切换为当前配队</button>';
    } else if (kind === 'pick') {
      title = '添加精灵'; var team = acc.teams[ui.pick], list = acc.mons.filter(function (x) { return team.indexOf(x.u) < 0; }).sort(function (a, b) { return b.lv - a.lv; });
      content = '<div class="picker-grid">' + list.map(function (x) { return '<button type="button" class="dmon" data-padd="' + ui.pick + '" data-u="' + x.u + '"><img src="' + form(x).img + '" alt=""><span class="nm">' + esc(form(x).name) + '</span><span class="lv">LV' + x.lv + '</span><span class="tc">' + tchips(SPMAP[x.sid].types) + '</span></button>'; }).join('') + '</div>' + (!list.length ? '<p class="empty-note">仓库里没有可以加入这支配队的精灵。</p>' : '');
    } else if (kind === 'replace' && m && ui.teamReplace && ui.teamReplace.incoming === m.u) {
      var swap = ui.teamReplace, roster = acc.teams[swap.team];
      if (!roster || roster.length !== TEAM_SIZE || roster.indexOf(m.u) >= 0) { closeBagPanel(); return; }
      var chosen = roster.indexOf(swap.outgoing) >= 0 && mon(swap.outgoing);
      title = '选择换下的精灵';
      content = '<div class="team-replace-incoming"><p>换入「' + esc(tName(swap.team)) + '」</p>' + prepMon(m) + '</div>' +
        '<div class="prep-choices" role="group" aria-label="当前队员">' + roster.map(function (u, i) {
          var member = mon(u), on = swap.outgoing === u;
          return member ? '<button type="button" class="prep-choice" data-team-outgoing="' + u + '" aria-pressed="' + on + '">' + prepMon(member, i ? '第 ' + (i + 1) + ' 位' : '首发') + '<span class="prep-check" aria-hidden="true">' + (on ? '✓' : '') + '</span></button>' : '';
        }).join('') + '</div><p class="hint">换入的精灵会接替所选队员的位置。</p>';
      footer = '<button type="button" class="btn ghost" data-bag-close>取消</button><button type="button" class="btn primary" data-team-replace-confirm' + (chosen ? '' : ' disabled') + '>确认替换</button>';
    } else if (kind === 'exp' && m) {
      title = '分配经验';
      content = (page === 'store' ? '' : '<div class="bag-exp-targets" aria-label="选择当前配队中的精灵">' + t.map(function (u) { var x = mon(u); return '<button type="button" class="btn' + (u === m.u ? ' primary' : '') + '" data-exp-target="' + u + '" aria-pressed="' + (u === m.u) + '">' + esc(form(x).name) + ' · LV' + x.lv + '</button>'; }).join('') + '</div>') + '<h3>' + esc(form(m).name) + '</h3>' + expBox(m);
    } else if (kind === 'ev' && m && ui.evMon === m.u) {
      title = '分配学习力';
      content = '<p class="hint">' + esc(form(m).name) + ' · 每10点学习力增加1点能力，单项上限' + EV_MAX + '。确认前可自由调整本次分配，已分配的学习力需用重置胶囊退回。</p><div class="ev-plan-grid">' + STAT_KEYS.map(function (k) {
        return '<article class="ev-plan-row" data-ev-row="' + k + '"><header><b>' + BASE_NAME[k] + '</b><span data-ev-preview></span></header><label>本次增加 <input type="number" min="0" step="1" inputmode="numeric" data-ev-input="' + k + '" aria-label="' + BASE_NAME[k] + '本次增加的学习力"></label><input type="range" min="0" step="1" data-ev-range="' + k + '" aria-label="拖动分配' + BASE_NAME[k] + '学习力"><div class="ev-plan-actions"><button type="button" data-ev-adjust="zero" data-ev-key="' + k + '">清零</button><button type="button" data-ev-adjust="10" data-ev-key="' + k + '">+10</button><button type="button" data-ev-adjust="max" data-ev-key="' + k + '">最大</button></div></article>';
      }).join('') + '</div><p class="ev-plan-totals" data-ev-remaining aria-live="polite"></p><p class="hint red" data-ev-status role="status"></p>';
      footer = '<button type="button" class="btn ghost" data-bag-close>取消</button><button type="button" class="btn primary" data-ev-confirm="1">确认分配</button>';
    } else if (kind === 'moves' && m) {
      title = '更换技能'; var source = document.createElement('div'); source.innerHTML = monDetail(m); var moves = source.querySelector('[data-mdfold="moves"] .mdf-body');
      content = '<p class="hint flash" role="status">选择已学习的技能，最多装备 4 个；更改会自动保存。</p>' + (moves ? moves.innerHTML : '');
    } else if (kind === 'item' && m && USE_ITEMS[ui.monItem] && itemFits(ui.monItem, m)) {
      var k = ui.monItem, it = USE_ITEMS[k]; title = it.name;
      content = '<p class="shop-description">' + esc(it.sd || it.d || '') + '</p><div class="mon-item-target"><img src="' + form(m).img + '" alt=""><span><small>使用对象</small><b>' + esc(form(m).name) + ' · LV' + m.lv + '</b></span></div>' + monItemUseHTML(k, m) + monItemBatchHTML() + '<p class="hint" role="status" aria-live="polite" data-mon-item-status>' + esc(ui.monItemBusy ? '正在使用道具……' : ui.monItemMsg || '') + '</p>';
      footer = '<button type="button" class="btn ghost" data-bag-close>取消</button><button type="button" class="btn primary" data-muse="' + k + '">确认使用</button>';
    } else if (kind === 'skill' && m) {
      title = '技能效果'; var tmp = document.createElement('div'); tmp.innerHTML = bagMoveCard(m, m.moves[ui.skillIdx], ui.skillIdx); var detail = document.createElement('div'); HSSKILL.fill(tmp.firstElementChild, detail); content = detail.innerHTML;
    } else { closeBagPanel(); return; }
    var d = $('bag-panel'), firstOpen = !d;
    if (!d) {
      d = document.createElement('div'); d.id = 'bag-panel'; d.className = 'soc-dlg'; document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        if (e.target === d || e.target.closest('[data-bag-close]')) { if (!ui.evBusy) closeBagPanel(); return; }
        var b = e.target.closest('button'); if (!b || b.disabled) return;
        if (b.hasAttribute('data-mon-item-min') || b.hasAttribute('data-mon-item-max')) { ui.monItemCount = b.hasAttribute('data-mon-item-max') ? GROW.monItemMax(acc, ui.monItem, mon(ui.sel)) : 1; updateMonItemBatch(d, mon(ui.sel)); return; }
        if (b.dataset.evAdjust) { var mm = mon(ui.sel), key = b.dataset.evKey, max = evDraftRoom(mm, key); ui.evDraft[key] = b.dataset.evAdjust === 'zero' ? 0 : b.dataset.evAdjust === 'max' ? max : Math.min(max, (ui.evDraft[key] || 0) + 10); ui.evMsg = ''; updateEvDraft(d, mm); return; }
        if (b.dataset.evConfirm) {
          if (ui.evBusy) return; ui.evBusy = true; updateEvDraft(d, mon(ui.sel));
          txRun('evBatch', { u: ui.evMon, values: Object.assign({}, ui.evDraft) }, function () { ui.evBusy = false; closeBagPanel(); renderProfile(); toast('学习力分配完成。'); }, function (err) { ui.evBusy = false; ui.evMsg = err; updateEvDraft(d, mon(ui.sel)); }); return;
        }
        if (b.dataset.teamChoice != null) { ui.teamChoice = +b.dataset.teamChoice; renderBagPanel(); return; }
        if (b.dataset.teamApply) { acc.active = ui.teamChoice; ui.sel = acc.teams[acc.active][0]; save(); closeBagPanel(); renderBag(); return; }
        if (b.hasAttribute('data-team-outgoing') && ui.teamReplace) { ui.teamReplace.outgoing = +b.dataset.teamOutgoing; renderBagPanel(); return; }
        if (b.hasAttribute('data-team-replace-confirm') && ui.teamReplace) {
          var swap = ui.teamReplace, roster = acc.teams[swap.team], incoming = mon(swap.incoming), outgoing = mon(swap.outgoing);
          var slot = roster ? roster.indexOf(swap.outgoing) : -1;
          if (!incoming || !outgoing || slot < 0 || roster.length !== TEAM_SIZE || roster.indexOf(incoming.u) >= 0) { closeBagPanel(); toast('配队已变更，请重新选择。'); return; }
          roster[slot] = incoming.u;
          save(); closeBagPanel(); renderTop();
          var trigger = profileHost().querySelector('[data-out="' + swap.team + '"]');
          if (trigger) trigger.focus({ preventScroll: true });
          toast(form(incoming).name + '已接替' + form(outgoing).name + '的位置。');
          return;
        }
        if (b.dataset.expTarget) { ui.sel = +b.dataset.expTarget; renderProfile(); return; }
        if (b.dataset.give || b.dataset.lvcap || b.dataset.muse) { onDetailClick(e); return; }
        onBagClick(e);
      });
      d.addEventListener('input', function (e) { if (e.target.matches('[data-ev-input], [data-ev-range]') && !ui.evBusy) { var key = e.target.dataset.evInput || e.target.dataset.evRange, mm = mon(ui.sel); ui.evDraft[key] = Math.max(0, Math.min(evDraftRoom(mm, key), Math.floor(+e.target.value) || 0)); ui.evMsg = ''; updateEvDraft(d, mm); return; } if (e.target.matches('[data-mon-item-range]') && !ui.monItemBusy) { ui.monItemCount = +e.target.value / +e.target.step; updateMonItemBatch(d, mon(ui.sel)); } });
      d.addEventListener('change', function (e) { if (e.target.matches('[data-amove]')) onDetailChange(e); if (e.target.matches('[data-mnat]')) ui.monItemChoice = e.target.value; });
    }
    var y = d.querySelector('.bag-panel-body') ? d.querySelector('.bag-panel-body').scrollTop : 0;
    var focused = document.activeElement, inPanel = d.contains(focused), focusId = inPanel && focused.id;
    var focusData = inPanel && [].find.call(focused.attributes, function (attr) { return attr.name.indexOf('data-') === 0; });
    if (kind === 'item') d.innerHTML = '<section class="soc-box shop-detail-box mon-item-dialog" role="dialog" aria-modal="true" aria-labelledby="mon-item-title"><header><span class="shop-detail-icon">' + H.itemIcon(ui.monItem) + '</span><div><small>道具使用</small><h2 id="mon-item-title">' + esc(title) + '</h2></div><button type="button" class="btn ghost" data-bag-close aria-label="关闭道具详情">×</button></header><div class="bag-panel-body shop-detail-scroll">' + content + '</div><footer>' + footer + '</footer></section>';
    else d.innerHTML = '<section class="soc-box bag-panel-box" role="dialog" aria-modal="true" aria-label="' + title + '"><header class="bag-panel-head"><h2>' + title + '</h2><button type="button" class="btn ghost" data-bag-close="1" aria-label="关闭">关闭</button></header><div class="bag-panel-body">' + content + '</div><footer class="soc-foot">' + footer + '</footer></section>';
    if (kind === 'ev') updateEvDraft(d, m);
    if (kind === 'item') {
      var select = d.querySelector('[data-mnat]');
      if (select && ui.monItemChoice != null && [].some.call(select.options, function (o) { return o.value === ui.monItemChoice && !o.disabled; })) select.value = ui.monItemChoice;
      updateMonItemBatch(d, m);
    }
    var restore = focusId ? [].find.call(d.querySelectorAll('[id]'), function (el) { return el.id === focusId; }) : focusData ? [].find.call(d.querySelectorAll('[' + focusData.name + ']'), function (el) { return el.getAttribute(focusData.name) === focusData.value; }) : null;
    if (restore && !restore.disabled) restore.focus({ preventScroll: true });
    else if (firstOpen || inPanel) d.querySelector('[data-bag-close]').focus({ preventScroll: true });
    d.querySelector('.bag-panel-body').scrollTop = y;
  }
  document.addEventListener('keydown', function (e) {
    var d = $('bag-panel'); if (!d) return;
    if (e.key === 'Escape') { e.preventDefault(); if (!ui.evBusy) closeBagPanel(); return; }
    if (e.key === 'Tab') {
      var buttons = [].filter.call(d.querySelectorAll('button, input, select, a[href]'), function (el) { return !el.disabled && el.getClientRects().length; });
      var first = buttons[0], last = buttons[buttons.length - 1];
      if (e.shiftKey && (document.activeElement === first || !d.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !d.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  });
  profileListen('skillinspect', function (e) { var card = e.target.closest('[data-bag-skill]'); if (card) { ui.skillIdx = +card.dataset.bagSkill; ui.bagPanel = 'skill'; renderBagPanel(); } });
  function onBagClick(e) {
    if (dragJust) { e.stopPropagation(); return; }
    var t = e.target;
    if (t.id === 'wel-x') { ui.welcome = false; renderBag(); return; }
    var b = t.closest('button'); if (!b) return;
    if (b.dataset.detailTab) { if (page === 'store') ui.storeDetailTab = b.dataset.detailTab; else ui.detailTab = b.dataset.detailTab; renderProfile(); return; }
    if (b.dataset.teamPanel) { ui.teamChoice = acc.active; ui.bagPanel = 'teams'; renderBagPanel(); return; }
    if (b.dataset.evPanel) { ui.evDraft = {}; ui.evMon = ui.sel; ui.evMsg = ''; ui.evBusy = false; ui.bagPanel = 'ev'; renderBagPanel(); return; }
    if (b.dataset.expPanel) { ui.bagPanel = 'exp'; renderBagPanel(); return; }
    if (b.dataset.movePanel) { ui.bagPanel = 'moves'; renderBagPanel(); return; }
    if (b.dataset.bagSkill != null) { ui.skillIdx = +b.dataset.bagSkill; ui.bagPanel = 'skill'; renderBagPanel(); return; }
    if (b.closest('#bag-detail, #store-detail')) { onDetailClick(e); return; }
    if (b.dataset.rmt != null) { var tm = acc.teams[+b.dataset.rmt]; tm.splice(tm.indexOf(+b.dataset.u), 1); if (!tm.length && acc.active === +b.dataset.rmt) { var nz = acc.teams.findIndex(function (x) { return x.length; }); if (nz >= 0) acc.active = nz; } save(); renderBag(); return; }
    if (b.dataset.topen != null) { var ti = +b.dataset.topen; if (!ui.tOpen) ui.tOpen = {}; ui.tOpen[ti] = !ui.tOpen[ti]; if (!ui.tOpen[ti] && ui.pick === ti) ui.pick = -1; renderBag(); return; }
    if (b.dataset.tren != null) { closeBagPanel(); teamRename(+b.dataset.tren); return; }
    if (b.dataset.tunlock) { var tpz = TX.D.TEAM_PRICE[acc.teamX | 0]; if (!tpz) return; if ((acc.energy || 0) < tpz) { toast('能量不足：解锁需要 ' + fmt(tpz) + ' 能量。'); return; } txRun('teamSlot', {}, function (r) { while (acc.teams.length < r.n) acc.teams.push([]); if (!ui.tOpen) ui.tOpen = {}; ui.tOpen[r.n - 1] = true; save(); renderBag(); renderRes(); toast('解锁了' + tName(r.n - 1) + '！消耗 ' + fmt(r.cost) + ' 能量。'); }); return; }
    if (b.dataset.mtab) { if (b.dataset.mtab === 'dex' && !dexOpen()) { toast('读完星际探索 · 荆楚号 · 学院部的剧情后，「黄冈秘鉴」才会开放。', prog('board').done ? '前往学院部' : '', '黄冈'); return; } go(b.dataset.mtab); return; }
    if (b.dataset.pickt != null) { ui.pick = +b.dataset.pickt; ui.bagPanel = 'pick'; renderBagPanel(); return; }
    if (b.dataset.pickx) { ui.pick = -1; renderBag(); return; }
    if (b.dataset.padd != null) { var tp = acc.teams[+b.dataset.padd], u = +b.dataset.u; if (tp.length < TEAM_SIZE && tp.indexOf(u) < 0) tp.push(u); if (tp.length >= TEAM_SIZE) { ui.pick = -1; closeBagPanel(); } ui.sel = u; save(); renderBag(); return; }
    if (b.dataset.active != null) { acc.active = +b.dataset.active; if (ui.tOpen) delete ui.tOpen[acc.active]; save(); renderBag(); return; }
    if (b.classList.contains('filled')) { ui.sel = +b.dataset.u; renderBag(); }
  }
  $('pg-bag').addEventListener('click', onBagClick);
  $('pg-bag').addEventListener('change', function (e) { if (e.target.closest('#bag-detail')) onDetailChange(e); });

  // 与配队排序一致：鼠标直接拖，触屏长按卡片任意位置拿起整张卡。
  var skillDrag = null, skillDragClickUntil = 0;
  function skillDragStart() {
    var d = skillDrag;
    if (!d || !d.grid.isConnected || !profileAvailable() || document.hidden) { skillDragEnd(false, true); return; }
    var r = d.card.getBoundingClientRect();
    d.dx = d.x - r.left; d.dy = d.y - r.top; d.to = d.from; d.on = true;
    document.dispatchEvent(new CustomEvent('skillreorderstart'));
    d.ghost = d.card.cloneNode(true); d.ghost.classList.add('bag-skill-ghost');
    d.ghost.removeAttribute('data-bag-skill'); d.ghost.removeAttribute('aria-label'); d.ghost.removeAttribute('aria-keyshortcuts');
    d.ghost.setAttribute('aria-hidden', 'true'); d.ghost.tabIndex = -1;
    d.ghost.style.width = r.width + 'px'; d.ghost.style.height = r.height + 'px';
    d.ghost.style.left = r.left + 'px'; d.ghost.style.top = r.top + 'px';
    d.card.classList.add('skill-drag-source'); document.body.classList.add('bag-skills-dragging');
    profileHost().appendChild(d.ghost);
  }
  function skillDragEnd(commit, blockClick) {
    if (!skillDrag) return;
    var d = skillDrag; skillDrag = null; clearTimeout(d.timer);
    if (d.ghost) d.ghost.remove();
    d.card.classList.remove('skill-drag-source');
    d.grid.querySelectorAll('.skill-drop-to').forEach(function (el) { el.classList.remove('skill-drop-to'); });
    document.body.classList.remove('bag-skills-dragging');
    if (d.card.hasPointerCapture(d.id)) d.card.releasePointerCapture(d.id);
    if (d.on || blockClick) skillDragClickUntil = Date.now() + 500;
    if (!d.on) return;
    var m = mon(d.u);
    if (!commit || !profileAvailable() || !d.grid.isConnected || !m || ui.sel !== d.u || d.to < 0 || d.to === d.from || JSON.stringify(m.moves) !== d.order) return;
    var name = m.moves.splice(d.from, 1)[0]; m.moves.splice(d.to, 0, name);
    save(); renderProfile();
    var card = profileHost().querySelector('[data-bag-skill="' + d.to + '"]'); if (card && !d.touch) card.focus({ preventScroll: true });
  }
  profileListen('pointerdown', function (e) {
    if (e.button > 0 || !e.isPrimary || skillDrag) return;
    skillDragClickUntil = 0;
    var card = e.target.closest('.bag-skill-grid [data-bag-skill]'), m = mon(ui.sel), touch = e.pointerType !== 'mouse';
    if (!card || !m) return;
    skillDrag = { card: card, grid: card.parentElement, id: e.pointerId, u: m.u, order: JSON.stringify(m.moves), count: m.moves.length, from: +card.dataset.bagSkill, to: -1, x: e.clientX, y: e.clientY, touch: touch, on: false };
    card.setPointerCapture(e.pointerId);
    if (touch) skillDrag.timer = setTimeout(skillDragStart, 280);
  });
  window.addEventListener('pointermove', function (e) {
    var d = skillDrag; if (!d || d.id !== e.pointerId) return;
    if (!d.grid.isConnected || !profileAvailable()) { skillDragEnd(false, true); return; }
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
      if (d.touch) { skillDragEnd(false, true); return; }
      skillDragStart(); if (!skillDrag) return;
    }
    e.preventDefault();
    d.ghost.style.left = (e.clientX - d.dx) + 'px'; d.ghost.style.top = (e.clientY - d.dy) + 'px';
    var hit = document.elementFromPoint(e.clientX, e.clientY), target = hit && hit.closest('.bag-skill');
    d.to = target && target.parentElement === d.grid ? Math.min([].indexOf.call(d.grid.children, target), d.count - 1) : -1;
    [].forEach.call(d.grid.children, function (el, i) { el.classList.toggle('skill-drop-to', i === d.to && i !== d.from); });
  }, { passive: false });
  window.addEventListener('pointerup', function (e) { if (skillDrag && skillDrag.id === e.pointerId) skillDragEnd(true); });
  window.addEventListener('pointercancel', function (e) { if (skillDrag && skillDrag.id === e.pointerId) skillDragEnd(false, true); });
  profileListen('lostpointercapture', function (e) { if (skillDrag && skillDrag.id === e.pointerId) skillDragEnd(false, true); });
  document.addEventListener('pointerdown', function (e) { if (skillDrag && skillDrag.id !== e.pointerId) skillDragEnd(false, true); }, true);
  profileListen('click', function (e) {
    if (e.detail > 0 && Date.now() < skillDragClickUntil) { skillDragClickUntil = 0; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  profileListen('keydown', function (e) {
    var card = e.target.closest('.bag-skill-grid [data-bag-skill]'), m = mon(ui.sel);
    var shift = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.key];
    if (!e.altKey || !card || !m || !shift) return;
    e.preventDefault(); skillDragEnd(false);
    var from = +card.dataset.bagSkill, to = from + shift; if (to < 0 || to >= m.moves.length) return;
    var name = m.moves.splice(from, 1)[0]; m.moves.splice(to, 0, name); save(); renderProfile();
    profileHost().querySelector('[data-bag-skill="' + to + '"]').focus({ preventScroll: true });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') skillDragEnd(false); });
  window.addEventListener('blur', function () { skillDragEnd(false); });
  window.addEventListener('resize', function () { skillDragEnd(false); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) skillDragEnd(false); });
  $('pg-items').addEventListener('click', function (e) {
    if (e.target.classList.contains('ib-dialog')) { closeItemDetail(); return; }
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (ui.itTab === 'wardrobe' && HSWARDROBE.click(acc, b, save)) {
      var attribute = b.hasAttribute('data-wear-slot') ? 'data-wear-slot' : 'data-wear-item';
      renderItems();
      var next = $('pg-items').querySelector('[' + attribute + '="' + b.getAttribute(attribute) + '"]');
      if (next) next.focus({ preventScroll:true });
      return;
    }
    if (b.dataset.itclose) { closeItemDetail(); return; }
    if (b.dataset.ittab) {
      ui.itTab = b.dataset.ittab; ui.itPage = 0; ui.itSel = null; ui.itMsg = '';
      renderItems(); $('pg-items').querySelector('[data-ittab="' + ui.itTab + '"]').focus({ preventScroll:true }); return;
    }
    if (b.dataset.itpage) { ui.itPage = (ui.itPage || 0) + +b.dataset.itpage; ui.itSel = null; ui.itMsg = ''; renderItems(); return; }
    if (b.dataset.itsel) { ui.itSel = b.dataset.itsel; ui.itMsg = ''; renderItems(); var close = document.querySelector('#pg-items [data-itclose]'); if (close) close.focus(); return; }
    if (b.dataset.ituse) { var item = b.dataset.ituse; if (item === 'rename') closeItemDetail(); useBagItem(item); return; }
    if (b.dataset.itgo) { if (b.dataset.itgo === 'seedshop' && !farmOpen()) { toast('读完支线「伟大的种植园」后开放。'); return; } closeItemDetail(); }
    if (b.dataset.itgo === 'weekly') { ex.view = 'weekly'; go('explore'); return; }
    if (b.dataset.itgo === 'princes' || b.dataset.itgo === 'hotpot') {
      HSACC.goHotpot(b.dataset.itgo === 'princes');
      if (b.dataset.itgo === 'hotpot') HSHOTPot.rewards();
      return;
    }
    if (b.dataset.itgo === 'store') { go('store'); return; }
    if (b.dataset.itgo === 'summon') { ex.view = 'summon'; ex.planet = 'jingchu'; go('explore'); return; }
    if (b.dataset.itgo === 'home') { HSACC.goHome(); return; }
    if (b.dataset.itgo === 'nursery') { enterNursery(); return; }
    if (b.dataset.itgo === 'seedshop') { ex.view = 'seedshop'; ex.area = '恩施'; ex.planet = 'jingchu'; go('explore'); return; }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('pg-items').hidden && document.querySelector('#pg-items .ib-dialog')) { closeItemDetail(); e.preventDefault(); }
    var areas = document.querySelector('.ship-areas-dialog');
    if (e.key === 'Escape' && areas) { areas.remove(); e.preventDefault(); }
  });
  $('pg-items').addEventListener('change', function (e) {
    if (e.target.name === 'it-t') { ui.itTarget = +e.target.value; ui.itMsg = ''; renderItems(); return; }
    if (e.target.id === 'it-nat') ui.itNat = e.target.value;
  });

  // 配队内拖动排序（鼠标直接拖；触屏长按后拖）
  var drag = null, dragJust = false;
  function dStart() {
    var r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
    g.classList.add('drag-ghost'); g.classList.remove('sel'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top; drag.ghost = g; document.body.appendChild(g);
    drag.el.classList.add('lifted'); drag.list.classList.add('dragging'); drag.on = true;
  }
  function dMove(x, y) {
    drag.ghost.style.left = (x - drag.dx) + 'px'; drag.ghost.style.top = (y - drag.dy) + 'px';
    var el = document.elementFromPoint(x, y), li = el && el.closest('li'), lis = [].slice.call(drag.list.children);
    var i = li && li.parentNode === drag.list ? lis.indexOf(li) : -1, n = acc.teams[drag.t].length;
    drag.to = i < 0 ? -1 : Math.min(i, n - 1);
    lis.forEach(function (l, k) { var sl = l.querySelector('.slot'); if (sl) sl.classList.toggle('drop-to', k === drag.to && drag.to !== drag.from); });
  }
  function dEnd(commit) {
    if (!drag) return; var d = drag; drag = null; clearTimeout(d.timer); if (!d.on) return;
    d.ghost.remove(); dragJust = true; setTimeout(function () { dragJust = false; }, 0);
    if (commit && d.to >= 0 && d.to !== d.from) { var t = acc.teams[d.t], u = t.splice(d.from, 1)[0]; t.splice(d.to, 0, u); save(); }
    renderBag();
  }
  $('pg-bag').addEventListener('pointerdown', function (e) {
    if (e.button > 0 || e.target.closest('.qx')) return;
    var sl = e.target.closest('.tbag .slot.filled'); if (!sl) return;
    var list = sl.closest('.tbag'), lis = [].slice.call(list.children);
    drag = { el: sl, list: list, t: +list.dataset.team, from: lis.indexOf(sl.parentNode), to: -1, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', on: false };
    if (drag.touch) drag.timer = setTimeout(function () { if (drag && !drag.on) { dStart(); dMove(drag.x0, drag.y0); } }, 280);
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.on) {
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) <= 6) return;
      if (drag.touch) { clearTimeout(drag.timer); drag = null; return; }
      dStart();
    }
    dMove(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { dEnd(true); });
  window.addEventListener('pointercancel', function () { dEnd(false); });
  document.addEventListener('touchmove', function (e) { if (drag && drag.on) e.preventDefault(); }, { passive: false });

  /* ---------- 精灵仓库 ---------- */
  var ALL_T = Object.keys(TYPE_COLOR);
  function filtered() {
    var f = ui.f, lo = Math.min(f.min, f.max), hi = Math.max(f.min, f.max);
    var list = acc.mons.filter(function (m) { return (!f.type || SPMAP[m.sid].types.indexOf(f.type) >= 0) && m.lv >= lo && m.lv <= hi; });
    var nm = function (m) { return form(m).name; };
    var cmp = { lvd: function (a, b) { return b.lv - a.lv || a.u - b.u; }, lva: function (a, b) { return a.lv - b.lv || a.u - b.u; }, got: function (a, b) { return a.u - b.u; }, name: function (a, b) { return nm(a).localeCompare(nm(b), 'zh-CN'); },
      ivd: function (a, b) { return ivSumOf(b) - ivSumOf(a) || b.lv - a.lv || a.u - b.u; }, iva: function (a, b) { return ivSumOf(a) - ivSumOf(b) || b.lv - a.lv || a.u - b.u; } }[f.sort] || function (a, b) { return b.lv - a.lv || a.u - b.u; };
    return list.sort(cmp);
  }
  var LV_PRE = [[1, 100, '全部'], [1, 24, 'LV1–24'], [25, 49, 'LV25–49'], [50, 100, 'LV50–100']];
  // 精灵一览（2026-10-27）：背包、仓库合成一栏，上面切换
  function monsTabs(cur) {
    return '<div class="fparts mons-tabs" role="tablist">' + [['bag', '背包'], ['store', '仓库'], ['release', '放生'], ['dex', '图鉴']].map(function (x) { var lk = x[0] === 'dex' && !dexOpen(); return '<button type="button" role="tab" class="tab' + (x[0] === cur ? ' on' : '') + '" aria-selected="' + (x[0] === cur) + '" data-mtab="' + x[0] + '"' + (lk ? ' title="读完荆楚号 · 学院部的剧情后开放"' : '') + '>' + x[1] + (lk ? ' 🔒' : '') + '</button>'; }).join('') + '</div>';
  }
  // 还能解锁的下一个配队
  function teamLockHTML() {
    var x = acc.teamX | 0, n = TEAM_N + x, p = TX.D.TEAM_PRICE[x];
    if (n >= TX.D.TEAM_MAX || !p) return '';
    return '<div class="team-lock"><b>🔒 ' + tName(n) + '</b><span class="hint">还可以再解锁 ' + (TX.D.TEAM_MAX - n) + ' 个配队</span><button class="btn primary" type="button" data-tunlock="1"' + ((acc.energy || 0) < p ? ' disabled title="能量不足"' : '') + '>用 ' + fmt(p) + ' 能量解锁</button></div>';
  }
  function collectionState(kind) {
    if (!ui.collections) ui.collections = {};
    return ui.collections[kind] || (ui.collections[kind] = { page: 0, anchor: 0, cols: 3, rows: 3, size: 9 });
  }
  function collectionPage(kind, list) {
    var state = collectionState(kind), pages = Math.max(1, Math.ceil(list.length / state.size));
    state.page = Math.max(0, Math.min(pages - 1, state.page));
    if (state.anchor >= list.length) state.anchor = state.page * state.size;
    return { state: state, pages: pages, list: list.slice(state.page * state.size, (state.page + 1) * state.size) };
  }
  function collectionPager(kind, part, count) {
    return '<nav class="collection-pages" aria-label="精灵翻页"><button type="button" class="btn ghost" data-colpage="-1" aria-label="上一页"' + (part.state.page ? '' : ' disabled') + '>‹</button><span role="status" aria-live="polite">' + (part.state.page + 1) + ' / ' + part.pages + '<small>共 ' + count + ' ' + (kind === 'dex' ? '类' : '只') + '</small></span><button type="button" class="btn ghost" data-colpage="1" aria-label="下一页"' + (part.state.page < part.pages - 1 ? '' : ' disabled') + '>›</button></nav>';
  }
  function collectionModal(kind, title, body) {
    return '<div class="soc-dlg collection-dialog" data-panel="' + kind + '"><section class="soc-box collection-dialog-box" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h2>' + esc(title) + '</h2><button type="button" class="btn ghost" data-collection-close="1">关闭</button></header><div class="collection-dialog-body">' + body + '</div></section></div>';
  }
  function collectionRender(kind, html) {
    var host = $('pg-' + kind), old = host.querySelector('.collection-dialog'), active = document.activeElement;
    var inPanel = old && old.contains(active), id = inPanel && active.id;
    var attr = inPanel && [].find.call(active.attributes, function (a) { return a.name.indexOf('data-') === 0; });
    var scroll = old ? old.querySelector('.collection-dialog-body').scrollTop : 0;
    host.innerHTML = html;
    var panel = host.querySelector('.collection-dialog');
    if (panel) {
      panel.querySelector('.collection-dialog-body').scrollTop = scroll;
      var focus = id ? $(id) : attr ? [].find.call(panel.querySelectorAll('[' + attr.name + ']'), function (e) { return e.getAttribute(attr.name) === attr.value; }) : null;
      if (focus && !focus.disabled) focus.focus({ preventScroll: true });
      else if (!old || inPanel) panel.querySelector('[data-collection-close]').focus({ preventScroll: true });
    } else if (old) {
      var trigger = host.querySelector(kind === 'store' ? '[data-u="' + ui.sel + '"]' : '[data-hg="' + dexSel + '"]') || host.querySelector('[data-store-filter], .mons-tabs .on');
      if (trigger) trigger.focus({ preventScroll: true });
    }
  }
  function collectionClose(kind) {
    if (kind === 'store') { if (ui.bagPanel) closeBagPanel(); ui.storePanel = null; renderStore(); }
    if (kind === 'dex') { ui.dexPanel = false; renderDex2(); }
  }
  ['store', 'release', 'dex'].forEach(function (kind) {
    var host = $('pg-' + kind);
    host.classList.add('collection-page');
    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-colpage]'); if (!b || b.disabled) return;
      var state = collectionState(kind); state.page += +b.dataset.colpage; state.anchor = state.page * state.size;
      if (kind === 'store') renderStore(); else if (kind === 'release') renderRelease(); else renderDex2();
      var next = host.querySelector('[data-colpage="' + b.dataset.colpage + '"]'); if (next && !next.disabled) next.focus({ preventScroll: true });
    });
    host.addEventListener('keydown', function (e) {
      var panel = host.querySelector('.collection-dialog'); if (!panel || $('bag-panel')) return;
      if (e.key === 'Escape') { e.stopPropagation(); collectionClose(kind); return; }
      if (e.key !== 'Tab') return;
      var controls = [].filter.call(panel.querySelectorAll('button,input,select,summary,[tabindex="0"]'), function (el) { return !el.disabled && el.getClientRects().length; });
      var first = controls[0], last = controls[controls.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    });
  });
  function renderStore() {
    var f = ui.f, list = filtered(), part = collectionPage('store', list), m = mon(ui.sel), ivSort = f.sort === 'ivd' || f.sort === 'iva';   // 按天赋排序时，卡片上直接显示天赋评级
    var cnt = {}; acc.mons.forEach(function (x) { SPMAP[x.sid].types.forEach(function (t) { cnt[t] = (cnt[t] || 0) + 1; }); });
    var filters = '<div class="filters" id="filters">' +
      '<div class="f-row"><span class="f-lab">属性</span><button type="button" class="fchip' + (!f.type ? ' on' : '') + '" data-ft="">全部<i>' + acc.mons.length + '</i></button>' +
      ALL_T.map(function (t) { return '<button type="button" class="fchip t' + (f.type === t ? ' on' : '') + (cnt[t] ? '' : ' zero') + '" style="--tc:' + TYPE_COLOR[t] + '" data-ft="' + t + '">' + t + '<i>' + (cnt[t] || 0) + '</i></button>'; }).join('') + '</div>' +
      '<div class="f-row"><span class="f-lab">等级</span>' + LV_PRE.map(function (p) { return '<button type="button" class="fchip' + (f.min === p[0] && f.max === p[1] ? ' on' : '') + '" data-flv="' + p[0] + '-' + p[1] + '">' + p[2] + '</button>'; }).join('') +
      '<span class="hint" style="margin-left:6px">自定义</span><input type="number" id="f-min" min="1" max="100" value="' + f.min + '" aria-label="最低等级" inputmode="numeric"><span>–</span><input type="number" id="f-max" min="1" max="100" value="' + f.max + '" aria-label="最高等级" inputmode="numeric"></div>' +
      '<div class="f-foot"><div class="f-row"><label class="f-lab" for="f-sort">排序</label><select id="f-sort">' +
      [['lvd', '等级从高到低'], ['lva', '等级从低到高'], ['ivd', '天赋评级从高到低'], ['iva', '天赋评级从低到高'], ['got', '获得顺序'], ['name', '名称']].map(function (o) { return '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select><span class="hint">显示 ' + list.length + ' / ' + acc.mons.length + ' 只</span></div>' +
      '</div></div>';
    var html = monsTabs('store') + '<div class="collection-toolbar"><button type="button" class="btn ghost" data-store-filter="1" aria-haspopup="dialog">筛选 / 排序</button><span class="hint">' + esc(f.type || '全部属性') + ' · LV' + Math.min(f.min, f.max) + '–' + Math.max(f.min, f.max) + ' · ' + list.length + ' 只</span></div><div class="collection-grid dex-grid" id="store-grid" aria-label="仓库精灵">' +
      (list.length ? part.list.map(function (x) {
        var ts = teamsOf(x.u);
        return '<button type="button" class="card' + (ui.sel === x.u ? ' sel' : '') + '" data-u="' + x.u + '">' +
          (ts.length ? '<span class="tms" title="' + esc(ts.map(function (y) { return tName(y.t) + (y.lead ? '·首发' : ''); }).join('、')) + '"><span class="' + (ts.some(function (y) { return y.t === acc.active; }) ? 'on' : '') + '">' + (ts.some(function (y) { return y.t === acc.active; }) ? '当前配队' : '已配队') + (ts.length > 1 ? ' · ' + ts.length + ' 队' : '') + '</span></span>' : '') +
          '<img src="' + form(x).img + '" alt="' + esc(form(x).name) + '"><span class="nm">' + esc(form(x).name) + '</span><span class="lv">LV' + x.lv + (ivSort ? gradeTag(x) : '') + '</span><span class="meta">' + tchips(SPMAP[x.sid].types) + '</span></button>';
      }).join('') : '<p class="empty-note">没有符合条件的精灵。</p>') +
      '</div>' + collectionPager('store', part, list.length);
    if (ui.storePanel === 'filters') html += collectionModal('filters', '筛选与排序', filters);
    if (ui.storePanel === 'detail' && m) html += '<div class="soc-dlg collection-dialog store-profile-dialog" data-panel="detail"><section class="soc-box collection-dialog-box store-profile-box" role="dialog" aria-modal="true" aria-label="精灵资料"><article class="bag-detail" id="store-detail">' + bagDetail(m, true) + '</article></section></div>';
    collectionRender('store', html);
    if (ui.bagPanel) renderBagPanel();
  }
  $('pg-store').addEventListener('click', function (e) {
    if (e.target.classList.contains('collection-dialog') || e.target.closest('[data-collection-close]')) { collectionClose('store'); return; }
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mtab) { if (b.dataset.mtab === 'dex' && !dexOpen()) { toast('读完星际探索 · 荆楚号 · 学院部的剧情后，「黄冈秘鉴」才会开放。', prog('board').done ? '前往学院部' : '', '黄冈'); return; } go(b.dataset.mtab); return; }
    if (b.dataset.storeFilter) { ui.storePanel = 'filters'; renderStore(); return; }
    if (b.closest('#store-detail')) { onBagClick(e); return; }
    if (b.dataset.ft != null) { ui.f.type = b.dataset.ft; collectionState('store').page = collectionState('store').anchor = 0; renderStore(); return; }
    if (b.dataset.flv) { var p = b.dataset.flv.split('-'); ui.f.min = +p[0]; ui.f.max = +p[1]; collectionState('store').page = collectionState('store').anchor = 0; renderStore(); return; }
    if (b.classList.contains('card')) { ui.sel = +b.dataset.u; ui.storePanel = 'detail'; renderStore(); }
  });
  $('pg-store').addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'f-min' || t.id === 'f-max') {
      var v = Math.max(1, Math.min(100, Math.round(+t.value) || (t.id === 'f-min' ? 1 : 100)));
      ui.f[t.id === 'f-min' ? 'min' : 'max'] = v; collectionState('store').page = collectionState('store').anchor = 0; renderStore(); return;
    }
    if (t.id === 'f-sort') { ui.f.sort = t.value; collectionState('store').page = collectionState('store').anchor = 0; renderStore(); return; }
    if (t.closest('#store-detail')) onDetailChange(e);
  });

  /* ---------- 精灵放生（2026-11-01）：规则在 js/engine/grow.js 的 release ---------- */
  var REL_TC = ['#3f8fd2', '#b36ad9', '#e0962a'];
  function relSel() { return ui.rel || (ui.rel = {}); }
  function relPicked() { var s = relSel(); return acc.mons.filter(function (m) { return s[m.u] && !GROW.relBlock(acc, m); }); }
  function relTag(m) { var t = GROW.relTier(m.sid); return t < 0 ? '' : '<span class="rel-tier" style="--rc:' + REL_TC[t] + '">' + GROW.REL_TIER[t].n + (m.shiny ? ' · 异色' : '') + '</span>'; }
  function renderRelease() {
    var s = relSel(), list = acc.mons.slice().sort(function (a, b) { var ba = GROW.relBlock(acc, a) ? 1 : 0, bb = GROW.relBlock(acc, b) ? 1 : 0; return ba - bb || a.lv - b.lv || a.u - b.u; });
    var part = collectionPage('release', list), pick = relPicked(), ex0 = 0, pt0 = 0; pick.forEach(function (m) { ex0 += GROW.relExp(m.lv); pt0 += GROW.relPt(m); });
    var html = monsTabs('release') +
      '<div class="rel-bar"><span class="rel-have">' + H.itemIcon('relPt') + '放生点数 <b>' + fmt((acc.items && acc.items.relPt) || 0) + '</b></span><span class="rel-legend">' + GROW.REL_TIER.map(function (T, i) { return '<span class="rel-tier" style="--rc:' + REL_TC[i] + '">' + T.n + ' ' + T.pt + ' 点</span>'; }).join('') + '</span></div>' +
      '<div class="rel-act"><span>已选 <b>' + pick.length + '</b> 只' + (pick.length ? ' · 可获得 <b>' + fmt(ex0) + '</b> 经验、<b>' + fmt(pt0) + '</b> 放生点数' : '') + '</span><span class="rel-btns"><button type="button" class="btn ghost" data-relall="1" title="不包括异色和超过 30 级的精灵">全选常见</button><button type="button" class="btn ghost" data-relclr="1"' + (pick.length ? '' : ' disabled') + '>清空</button><button type="button" class="btn primary" data-relgo="1"' + (pick.length ? '' : ' disabled') + '>放生</button></span></div>' +
      '<div class="collection-grid dex-grid rel-grid" aria-label="放生精灵">' + part.list.map(function (m) {
        var why = GROW.relBlock(acc, m), on = !why && s[m.u];
        return '<button type="button" class="card rel' + (on ? ' sel' : '') + (why ? ' lock' : '') + '" data-relu="' + m.u + '"' + (why ? ' aria-disabled="true"' : ' aria-pressed="' + !!on + '"') + '>' + (on ? '<span class="rel-ck" aria-hidden="true">✓</span>' : '') +
          '<img src="' + form(m).img + '" alt="' + esc(form(m).name) + '"><span class="nm">' + esc(form(m).name) + '</span><span class="lv">LV' + m.lv + '</span>' + relTag(m) +
          '<span class="meta">' + (why ? '🔒 ' + why : '+' + fmt(GROW.relExp(m.lv)) + ' 经验 · +' + GROW.relPt(m) + ' 点') + '</span></button>';
      }).join('') + (!list.length ? '<p class="empty-note">还没有精灵。</p>' : '') + '</div>' + collectionPager('release', part, list.length);
    $('pg-release').innerHTML = html;
  }
  function releaseAsk() {
    var pick = relPicked(); if (!pick.length) return;
    var ex0 = 0, pt0 = 0; pick.forEach(function (m) { ex0 += GROW.relExp(m.lv); pt0 += GROW.relPt(m); });
    if (pick.length > GROW.REL_MAX) { toast('一次最多放生 ' + GROW.REL_MAX + ' 只。'); return; }
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'rel-dlg';
    d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" aria-label="确认放生"><span class="tape l"></span><span class="tape r"></span><span class="step">放生</span><h2>要放生这 ' + pick.length + ' 只精灵吗？</h2>' +
      '<p class="rel-names">' + pick.slice(0, 12).map(function (m) { return esc(form(m).name) + ' LV' + m.lv; }).join('、') + (pick.length > 12 ? ' 等' : '') + '</p>' +
      '<p>将获得 <b>' + fmt(ex0) + '</b> 经验、<b>' + fmt(pt0) + '</b> 放生点数。</p><p class="hint">放生后不能找回。</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-relx="1">再想想</button><button type="button" class="btn primary" data-relok="1">确认放生</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-relx]')) { d.remove(); return; }
      if (!e.target.closest('[data-relok]')) return;
      d.remove();
      txRun('release', { us: pick.map(function (m) { return m.u; }) }, function (res) { ui.rel = {}; if (pick.some(function (m) { return m.u === ui.sel; })) ui.sel = null; renderRes(); renderRelease(); toast('放生了 ' + res.n + ' 只精灵，获得 ' + fmt(res.exp) + ' 经验、' + fmt(res.pt) + ' 放生点数。'); });
    });
  }
  $('pg-release').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mtab) { if (b.dataset.mtab === 'dex' && !dexOpen()) { toast('读完星际探索 · 荆楚号 · 学院部的剧情后，「黄冈秘鉴」才会开放。', prog('board').done ? '前往学院部' : '', '黄冈'); return; } go(b.dataset.mtab); return; }
    var s = relSel(), y = HSVIEW.y();
    if (b.dataset.relu) { var m = mon(+b.dataset.relu), why = m && GROW.relBlock(acc, m); if (why) { toast(why === '在配队里' ? '这只精灵在配队里，先把它移出配队才能放生。' : why === '主宠' ? '主宠是你最初的伙伴，不能放生。' : '这只精灵只能拥有一只，不能放生。'); return; } s[m.u] = !s[m.u]; }
    else if (b.dataset.relall) acc.mons.forEach(function (m) { if (!GROW.relBlock(acc, m) && GROW.relTier(m.sid) === 0 && !m.shiny && m.lv <= 30) s[m.u] = true; });   // 2026-11-03：超过 30 级的不一键选中（练过的精灵要手动选）
    else if (b.dataset.relclr) ui.rel = {};
    else if (b.dataset.relgo) { releaseAsk(); return; }
    else return;
    renderRelease(); HSVIEW.to(0, y);
  });

  /* ---------- 黄冈秘鉴：按进化系点亮 ---------- */
  var DEX_ALL = SP.concat(EXTRA_SP);
  // 没见过的精灵 / 形态：灰色实心剪影，只看得出轮廓。占位图（svg）没有剪影文件时用滤镜压成灰色
  function silTag(sid, i) {
    var p = SILHOUETTES[sid + '_' + (i || 0)];
    return p ? '<img class="sil" src="' + p + '" alt="">' : '<img class="sil fb" src="' + formImg(SPMAP[sid], i || 0) + '" alt="">';
  }
  function owned(sid) { return acc.mons.some(function (m) { return m.sid === sid; }); }
  function litCount() { return acc ? DEX_ALL.filter(function (s) { return owned(s.id); }).length : 0; }
  // 见过：剧情里出现过立绘、或在剧情对战中交过手（竞技对战不算）。只解锁名字，图仍是黑白的
  function seeMon(sid, lv) { if (acc && ACC.seeMon(acc, sid, lv)) save(); }
  function seeStep(st, mons) {
    if (mons === 'all' || st.pick) STARTERS.forEach(function (sid) { seeMon(sid, START_LV); });
    if ((mons === 'pair' || mons === 'all') && acc.rival) seeMon(acc.rival, START_LV);
    if (st.battle && FIGHTS[st.battle]) fightTeam(FIGHTS[st.battle]).forEach(function (x) { if (SPMAP[x.sid] && !SPMAP[x.sid].nodex) seeMon(x.sid, x.lv); });   // 剧情战斗的对手记进图鉴（team 也可以是函数；木桩不算）
    if (mons && mons.indexOf('tw:') === 0) seeMon(mons.slice(3), 3);
    if (mons && mons.indexOf('mon:') === 0) seeMon(mons.split(':')[1], +mons.split(':')[2] || 1);
  }
  // 记录见过 / 获得过的进化形态（图鉴里没见过的形态显示为灰色）
  function markForm(sid, st) { if (ACC.markForm(acc, sid, st)) save(); }
  // 图鉴标题：玩家见过的最高一阶的名字
  function topName(s) {
    var i = evoLast(s); while (i > 0 && !formKnown(s.id, i)) i--;
    return form({ sid: s.id, lv: s.evo[i].lv }).name;
  }
  function formKnown(sid, st) { return !!(acc.forms && acc.forms[sid] && acc.forms[sid][st]); }
  // 旧存档：按已经读过的剧情补记
  function syncSeen() {
    if (!acc) return;
    acc.mons.forEach(function (m) { markForm(m.sid, stageOf(SPMAP[m.sid], m.lv)); });
    if (!acc.story) return;
    Object.keys(acc.story).forEach(function (k) {
      var arr = SCRIPT[k], p = acc.story[k]; if (!arr || !p) return;
      var end = p.done ? arr.length : Math.min(arr.length, (p.at || 0) + 1);
      for (var i = 0; i < end; i++) if (!skipStep(arr[i], p)) seeStep(arr[i], arr[i].mons);
    });
  }
  function seenForm(s) { return form({ sid: s.id, lv: s.evo[acc.seen[s.id]].lv }); }
  var dexSel = null;
  // 图鉴排序（2026-11-02）：按编号倒序（新的在前），没有编号的放在最后
  function dexOrder() { var no = function (s) { var v = parseInt((s.evo && s.evo[0] && s.evo[0].no) || '', 10); return isNaN(v) ? -1 : v; }; return DEX_ALL.map(function (s, i) { return { s: s, i: i, n: no(s) }; }).sort(function (a, b) { return (a.n < 0) - (b.n < 0) || b.n - a.n || a.i - b.i; }).map(function (x) { return x.s; }); }
  function renderDex2() {
    syncSeen();
    var n = litCount(), T = TITLES[0], part = collectionPage('dex', dexOrder());
    var ns = DEX_ALL.filter(function (s) { return !owned(s.id) && acc.seen && acc.seen[s.id] !== undefined; }).length;
    if (dexSel && !owned(dexSel)) dexSel = null;
    var html = monsTabs('dex') + '<div class="collection-toolbar collection-progress" title="' + esc((acc.titles || []).indexOf(T.id) >= 0 ? '已获得称号「' + T.n + '」' : '再点亮 ' + Math.max(0, 3 - n) + ' 类，可获得称号「' + T.n + '」') + '"><span>已点亮 <b>' + n + '</b> / ' + DEX_ALL.length + (ns ? ' · 见过 ' + ns : '') + '</span><div class="pbar2"><i style="width:' + (n / DEX_ALL.length * 100) + '%"></i></div></div>' +
      '<div class="collection-grid dex-grid hg-grid" aria-label="精灵图鉴">' + part.list.map(function (s) {
        var on = owned(s.id), best = 0;
        acc.mons.forEach(function (m) { if (m.sid === s.id) best = Math.max(best, stageOf(s, m.lv)); });
        var seen = !on && acc.seen && acc.seen[s.id] !== undefined, sf = seen ? seenForm(s) : null;
        // 完全没见过的精灵：只显示一阶形态的全黑剪影
        var img = on ? form({ sid: s.id, lv: s.evo[best].lv }).img : seen ? sf.img : null;
        var no = s.evo && s.evo[0].no ? 'No.' + s.evo[0].no + '–' + s.evo[evoLast(s)].no : '';
        return '<button type="button" class="card hg' + (on ? ' on' : seen ? ' off seen' : ' off unseen') + (dexSel === s.id ? ' sel' : '') + '" data-hg="' + s.id + '"' + (on ? '' : ' aria-disabled="true"') + '>' +
          (no ? '<span class="hgno">' + no + '</span>' : '') + (img ? '<img src="' + img + '" alt="">' : silTag(s.id, 0)) + '<span class="nm">' + (on ? esc(topName(s)) + '系' : seen ? esc(sf.name) : '？？？') + '</span>' +
          '<span class="meta">' + (on ? tchips(s.types) : '<span>' + (seen ? '见过 · 未获得' : '未获得') + '</span>') + '</span></button>';
      }).join('') + '</div>' + collectionPager('dex', part, DEX_ALL.length);
    if (ui.dexPanel && dexSel) html += collectionModal('dex', '图鉴资料', '<article class="detail" id="hg-detail">' + hgDetail(dexSel) + '</article>');
    collectionRender('dex', html);
  }
  function hgDetail(sid) {
    if (!sid) return '<p class="empty-note">点击已点亮的精灵，查看秘鉴里记载的资料。灰色的精灵还没有带回来过。</p>';
    var s = SPMAP[sid];
    var forms = s.evo.map(function (e, i) {
      var n = formRawName(s, i); n = n ? n.replace('?', '') : s.name + '·' + stageLabel(s, i); if ((s.placeholder || s.tbdForms) && i > 0) n = '？';
      var img = formImg(s, i), kn = formKnown(s.id, i);
      if (!kn) return '<li class="unk"><span class="hgf">' + silTag(s.id, i) + '</span><b>' + (e.no ? '<span class="dexno">No.' + e.no + '</span>' : '') + '？？？</b><small>' + stageLabel(s, i) + ' · ' + (i === 0 ? 'LV1 起' : 'LV' + e.lv + ' 进化') + '</small><p class="hint">还没有见过这一形态。</p></li>';
      return '<li><button type="button" class="hgf" data-abig="' + s.id + '|' + i + '"><img src="' + img + '" alt=""></button><b>' + (e.no ? '<span class="dexno">No.' + e.no + '</span>' : '') + esc(n) + '</b><small>' + stageLabel(s, i) + ' · ' + (i === 0 ? 'LV1 起' : 'LV' + e.lv + ' 进化') + '</small>' + (e.d ? '<p>' + esc(e.d) + '</p>' : '') + '</li>';
    }).join('');
    var stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map(function (k) { var b = s.base[k]; return '<span>' + BASE_NAME[k] + '</span><span>' + b + '</span><span class="bar"><i style="width:' + Math.min(100, b / 150 * 100) + '%"></i></span><span></span>'; }).join('');
    return '<span class="tape r"></span><div class="moves-head"><h3 class="hgt">' + esc(topName(s)) + '系</h3>' + tchips(s.types) + '</div>' +
      '<ol class="hg-forms' + (s.evo.length === 2 ? ' n2' : '') + '">' + forms + '</ol>' +
      '<div class="trait"><p><b>特性 · ' + esc(s.ability.n) + '</b>　<span class="blue">' + esc(s.ability.d) + '</span></p></div>' +
      '<div><h4 style="margin:0 0 6px">种族值</h4><div class="stats">' + stats + '<span class="sum">种族值总和 ' + total(s) + '</span></div></div>';
  }
  function total(s) { var n = 0; for (var k in s.base) n += s.base[k]; return n; }
  $('pg-dex').addEventListener('click', function (e) {
    if (e.target.classList.contains('collection-dialog') || e.target.closest('[data-collection-close]')) { collectionClose('dex'); return; }
    var mt = e.target.closest('[data-mtab]'); if (mt) { go(mt.dataset.mtab); return; }
    var bg = e.target.closest('[data-abig]'); if (bg) { var q = bg.dataset.abig.split('|'); H.big(q[0], +q[1]); return; }
    var c = e.target.closest('[data-hg]'); if (!c) return;
    if (!owned(c.dataset.hg)) {
      var sd = SPMAP[c.dataset.hg];
      toast(acc.seen && acc.seen[sd.id] !== undefined ? '见过「' + seenForm(sd).name + '」，但还没有把它带回来，秘鉴里只记下了名字。' : '还没有带回过这一类精灵，秘鉴里这一页还是灰的。');
      return;
    }
    dexSel = c.dataset.hg; ui.dexPanel = true; renderDex2();
  });

  /* ---------- 星际探索：选星球 → 选地点 → 剧情（galgame 式对话） ---------- */
  function renderChristmas() {
    var el = $('pg-christmas'), panel = ui.xmasPanel || 'home';
    HSCHRISTMAS.render(el, acc, panel, PVE.helenaOpen(acc));
    HSCHRISTMAS.gate(el, '正在载入' + (panel === 'gifts' ? 'Vanber的圣诞礼物' : panel === 'shop' ? 'Threego的苏格兰杂货铺' : '圣诞活动') + '～', function () { HSCHRISTMAS.maybeStory(panel); });
  }
  function goChristmas(panel) {
    if (!PVE.helenaOpen(acc)) { toast('完成地球主线后开放圣诞活动'); return; }
    if ((panel === 'gifts' && !CHRISTMAS.sceneOpen(acc, 1)) || (panel === 'shop' && !CHRISTMAS.sceneOpen(acc, 2))) { toast(panel === 'gifts' ? '先带上巴洛，去城堡大门敲门' : '先完成Vanber的一项任务'); return; }
    if (panel === 'snow') { HSHELENA.openPanel(); return; }
    ui.xmasPanel = panel || 'home';
    if (panel === 'gifts') {
      var L = LOADER.show('正在载入Vanber的圣诞礼物～', {delay:120}); L.to(.7);
      txRun('christmas', { a: 'visit' }, function () { L.done(function () { go('christmas'); }); }, function (err) { L.close(); toast(err); }); return;
    }
    go('christmas');
  }
  var PLANETS = [
    { id: 'helena', name: '海伦娜星', d: '被不明黑洞牵引而来的圣诞星球，城堡大门后藏着熟悉的人影', sites: ['helenaArrival'], wild: true, ptype: '圣诞星球', color: ['#bcdce7', '#ba3545'], img: 'images/planets/helena_v2.png', after: 'jiuquan' },
    { id: 'earth', name: '地球', d: '我们出发的地方。', sites: ['school', 'river', 'jiuquan'] },
    { id: 'jingchu', name: '荆楚号', d: '环绕地球运行的星际探索舰，轮廓和湖北省一模一样。', sites: ['board', 'xiaogan', 'academy', 'storage'], ship: true, after: 'jiuquan' },
    { id: 'station', name: '空间站', d: '停泊在荆楚号后方的空间站，先驱之塔就建在这里。', sites: [], station: true, after: 'flora1' },
    { id: 'sarena', name: '争霸赛', d: '精灵王争霸赛：报名、抽签、赛程和积分榜都在这里。', sites: [], sarena: true, after: 'flora1' },   // 2026-10-19
    { id: 'tower', name: '先驱之塔', d: '空间站里的一座高塔，共 60 层。每一层都守着一批强大的精灵，塔顶住着死神。', sites: [], tower: true, after: 'flora1', inStation: true },
    { id: 'flora', name: '芙罗拉星', d: '草系星球。丛林、草甸和盐碱地里栖息着许多野生精灵。', sites: ['flora1', 'flora2', 'flora3', 'flora4', 'flora5', 'flora6', 'flora7', 'travelcat', 'barrenMys'], wild: true, ptype: '草系星球', color: ['#9fd08a', '#3f7d4a'], get img() { return floraFallen() ? 'images/planets/flora_corrupt.webp?v=3' : 'images/planets/flora.webp?v=3'; }, after: 'board' },
    { id: 'kamble', name: '坎伯兰星', d: '水系星球。整颗星球都被海洋覆盖，从水面一直往下，是浅水区和深不见底的深海区。', sites: ['kb2', 'kb3', 'kb4', 'kb5', 'kb6', 'kb7', 'kb8'], storyIds: ['kb1', 'kb2', 'kb3', 'kb4', 'kb5', 'kb6', 'kb7', 'kb8'], storyEmpty: '第二章 · 坎伯兰星：读完第十一段「盐碱地之下」后，到荆楚号 · 随州 · 编钟通讯站开始。', wild: true, ptype: '水系星球', color: ['#8cc6ea', '#2a6fb0'], get img() { return 'images/planets/kamble_' + kbStage() + '.webp?v=2'; }, after: 'flora1' },
    { id: 'pompeii', name: '庞贝星', d: '火系星球。火山终年喷发，地面被熔岩烤得发烫。', sites: ['pp1', 'pp2', 'pp3'], storyIds: ['pp1', 'pp2', 'pp3'], storyEmpty: '读完第十九段「玫瑰之战」后开放庞贝星主线，从荆楚号继续。', wild: true, ptype: '火系星球', color: ['#f2a46b', '#b3401f'], img: 'images/planets/pompeii.webp', after: 'flora1' },
    { id: 'laiting', name: '莱汀陨石带', d: '电系区域。无数陨石在雷暴中漂浮。', sites: [], wild: true, ptype: '电系陨石带', color: ['#f1dd73', '#7a6a1a'], belt: true, img: 'images/planets/laiting.webp', after: 'flora1' },
    { id: 'white', name: '白之星', d: '冰系星球。离太阳最远，整颗星球都裹在冰雪里。', sites: ['iceYado'], storyIds: ['iceYado'], storyEmpty: '读完第一章 · 芙罗拉星后开放世界任务「冰封深处的小精灵？」。', wild: true, ptype: '冰系星球', color: ['#e4f2fa', '#6aa6c8'], img: 'images/planets/white.webp', after: 'flora1' },
    { id: 'kongyan', name: '空岩星', d: '地面系和飞行系的星球。', sites: [], wild: true, ptype: '地面 · 飞行星球', color: ['#e2cfa8', '#8a6a45'], soon: true },
    { id: 'ivy', name: '常春藤前哨站', d: '常春藤在马亚尔星系的据点。', sites: [], ptype: '据点', ivy: true, soon: true }
  ];
  // 坎伯兰星的样子随剧情变化：0 是平常的蓝色，越往后越红（4 最红）。KB_STAGE_SITES 里每读完一段剧情，往后变一档
  var KB_STAGE_SITES = [];
  function kbStage() { return prog('kb8').done ? 0 : prog('kb7').done ? 4 : prog('kb6').done ? 2 : 0; }   // 2026-11-01：打赢玫瑰星云（第十九段）后变回蓝色   // 2026-10-31：保卫战期间变红一些，星云显现之后最红
  // 马亚尔星系：星系图上每颗星球的位置（% 坐标）和大小（占图宽的 %）；没有星球的位置显示「？」
  var MAYAR = { helena: [71.3, 32, 8.5], flora: [84.1, 51.4, 12], kamble: [58.3, 63.4, 9], pompeii: [30.4, 42.3, 8.5], laiting: [16.2, 28.2, 11], white: [8.5, 58, 7.5], kongyan: [43.3, 21.1, 8.5], ivy: [59.8, 26.6, 8] };   // 白之星离太阳最远
  var MAYAR_UNK = [[35.9, 28.9]];
  function regionsOf(pid) { return WILD_REGIONS.filter(function (R) { return R.planet === pid; }); }
  function planetOf(pid) { return PLANETS.filter(function (p) { return p.id === pid; })[0]; }
  // 荆楚号的 17 个部门，对应湖北省的 17 个市州（林区）
  var DEPTS = {
    武汉: ['指挥中枢', '舰桥所在，统筹全舰'], 孝感: ['孝感大厅', '竞技对战与模拟对战系统'], 鄂州: ['鄂州港', '停泊与对接'],
    黄冈: ['学院部', '课堂与做题家培训'], 黄石: ['冶炼工坊', '维修与制造'], 咸宁: ['温泉生活区', '宿舍与休息'],
    随州: ['编钟通讯站', '对外通讯与广播'], 襄阳: ['古城防卫部', '护盾与武备'], 十堰: ['引擎舱', '主引擎与动力'],
    宜昌: ['三峡能源核心', '全舰能源供给'], 恩施: ['生态舱', '种植与氧气循环'], 神农架: ['精灵保育区', '收容与照料野生精灵'],
    荆州: ['典籍馆', '资料与档案'], 荆门: ['物资仓储', '补给与仓库'], 天门: ['陆羽茶室', '船员的休息舱（家园）'],
    潜江: ['食堂', '餐饮补给'], 仙桃: ['体能馆', '体能与失重训练']
  };
  var SITES = {
    helenaArrival: { name: '意外的圣诞航行', planet: 'helena', chapter: '活动 · 意外的圣诞航行', side: true, event: true, bg: 'cockpit_p', after: 'jiuquan', need: function () { return PVE.helenaOpen(acc); }, needText: '完成地球主线', endText: '海伦娜星已开放，试着敲敲城堡大门' },
    school: { name: '省实验中学', planet: 'earth', chapter: '第一段 · 月考之后', bg: 'gate', d: '月考成绩公布后的第二天，张老师有一件「天大的好事」要宣布，还要为你们挑选伙伴精灵。' },
    river: { name: '武昌江边', planet: 'earth', chapter: '第二段 · 江边出发', bg: 'qiyi', d: '出发的日子到了。从起义门到彭刘杨路，再坐大巴驶过长江大桥，一路向西。', after: 'school' },
    jiuquan: { name: '酒泉卫星发射中心', planet: 'earth', chapter: '第三段 · 准备发射', bg: 'jslc', d: '穿过戈壁和沙丘，大巴终于抵达发射中心。在这里，你们遇见了要去太空寻找奶弟的女孩 Threego。', after: 'river' },
    board: { name: '鄂州港', planet: 'jingchu', dept: '鄂州', chapter: '第四段 · 登上荆楚号', bg: 'orbit', d: '火箭升空，进入轨道。等在那里的，是一艘和湖北省地图一模一样的飞船。', after: 'jiuquan', pos: [22, 70] },
    academy: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 黄冈秘鉴', side: true, bg: 'pod_p', d: '学院部里收着一本记录所有精灵的「黄冈秘鉴」。读完后开放「黄冈秘鉴」。', after: 'board', pos: [50, 72] },
    dexApprentice: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 见习做题家', side: true, bg: 'pod_p', d: '黄冈秘鉴里亮起了新的记录，回学院部找 Bttp 盖章。', after: 'academy', pos: [77, 78], need: function () { return qClaimed('w_dex') || litCount() >= 3; }, needText: '在黄冈秘鉴中点亮 3 类精灵', endText: '可以在任务面板领取「见习做题家」的支线奖励。' },
    flora1: { name: '盐碱地', planet: 'flora', chapter: '第五段 · 降临芙罗拉', bg: 'fl_salt', d: '第一支地面探索小队降落在了芙罗拉星。可着陆舱偏离了坐标，落进了弥漫着瘴气的盐碱地……', after: 'board' },
    flora2: { name: '卡罗聚集地', planet: 'flora', chapter: '第六段 · 卡罗的不安', bg: 'fl_meadow', d: '小队回到草甸上的卡罗聚集地，却听说有不知名的生物在猎杀被瘴气侵染的精灵。', after: 'flora1' },
    flora3: { name: '丛林边缘', planet: 'flora', chapter: '第七段 · 猎杀者', bg: 'fl_maple', d: '野外的精灵们「败下阵来」的消息传开了。傍晚，丛林边缘的草丛里，三人和卡罗屏住了呼吸……', after: 'flora2', need: function () { return spareN() >= SPARE_N; }, needText: '在芙罗拉星的丛林或草甸「假装击败」' + 5 + ' 只野生精灵，引出猎杀者' },
    flora4: { name: '丛林深处', planet: 'flora', chapter: '第八段 · 深入丛林', bg: 'fl_maple', d: 'Threego 循着点点的气味独自闯进了丛林，Vanber 又被头盔砸晕了。天快黑了，只能一个人进去找她……', after: 'flora3', need: function () { return prog('travelcat').done; }, needText: '完成世界任务「旅行猫」' },
    flora5: { name: '山毛榉林', planet: 'flora', chapter: '第九段 · 林中的猎手', bg: 'fl_beech', d: 'Vanber 也追进了丛林。大家会合之后，那些训练有素的卡莱，又出现了……', after: 'flora4' },
    flora6: { name: '盐碱地边缘', planet: 'flora', chapter: '第十段 · 瘴气之源', bg: 'fl_salt', d: '一行人决定前往盐碱地，去看看瘴气真正的源头。', after: 'flora5' },
    // 2026-10-24：全服瘴气驱逐战击破 500 只后开放；读完后芙罗拉星恢复（瘴气精灵移到「瘴气污染的记录」里），第一章完结
    flora7: { name: '盐碱地之下', planet: 'flora', chapter: '第十一段 · 盐碱地之下', bg: 'fl_salt', d: '芙罗拉星上的大多数精灵依然被瘴气缠着。必须从根源上解决问题——这一次，一行人决定真正踏上盐碱地。', after: 'flora6',
      need: function () { pwFetch(); return !!(PW.data && PW.data.total >= 500) && (miaK() >= 10 || prog('flora7').at > 0); },
      get needText() { return PW.data && PW.data.total >= 500 ? '在芙罗拉星的丛林或草甸累计击败 10 只被瘴气污染的野生精灵（' + Math.min(10, miaK()) + ' / 10）' : '全服「瘴气驱逐战」击破数达到 500（目前 ' + (PW.data ? PW.data.total : '?') + ' 只）'; } },   // 2026-10-27：加上本账号累计击败 10 只瘴气污染精灵
    // 2026-10-31：第二章 · 坎伯兰星（未完待续）
    kb1: { name: '编钟通讯站', planet: 'jingchu', dept: '随州', chapter: '第十二段 · 远航', bg: 'bridge2_p', d: '编钟通讯站的 Jager 上尉找到了地面小队：下一站，是一颗被海洋覆盖的星球。', after: 'flora7', pos: [50, 64] },
    kb2: { name: '冥岛', planet: 'kamble', chapter: '第十三段 · 冥岛的歌声', bg: 'kb_isle', d: '穿梭机飞到冥岛上空时，海面上传来一阵奇怪的歌声……', after: 'kb1', fpart: 'story' },
    kb3: { name: '浅水区', planet: 'kamble', chapter: '第十四段 · 墨水结晶', bg: 'kb_lookup', d: '为了找到辰爷、拿到解药，你和 Bttp 潜进了坎伯兰星的海里。', after: 'kb2', fpart: 'story' },
    kb4: { name: '墨迹的尽头', planet: 'kamble', chapter: '第十五段 · 墨迹追踪', bg: 'kb_shore', d: '海面上还残留着一道淡淡的墨迹。只要跟着它，就能找到辰爷和 Threego。', after: 'kb3', fpart: 'story' },
    kb5: { name: '幽深地', planet: 'kamble', chapter: '第十六段 · 深海同行', bg: 'kb_floor', d: '被巨浪拍进深海之后，睁开眼睛，身边的人是……辰爷？', after: 'kb4', fpart: 'story' },
    pp1: { name: '编钟通讯站', planet: 'jingchu', dept: '随州', chapter: '第二十段 · 跑掉的人', bg: 'bridge_p', d: '回到荆楚号，大家才想起少了一个人。辰爷到底跑去了哪里？', after: 'kb8', pos: [64, 46] },
    pp2: { name: '熔岩原', planet: 'pompeii', chapter: '第二十一段 · 太烫了', bg: 'pp_lake', d: '刚下飞船就热得受不了。带一只水系或冰系精灵给大家降温，再去问问岩浆里的赫菲斯。', after: 'pp1', fpart: 'story' },
    pp3: { name: '饮火城外', planet: 'pompeii', chapter: '第二十二段 · 火鸡冲锋', bg: 'pp_fort', d: '进城许可会让手机爆炸，城墙又坚不可摧。岸边那几只饿肚子的火鸡，倒是冲得挺猛……', after: 'pp2', fpart: 'story', endText: '饮火城的墙上撞出了一个洞。庞贝星（上）到此结束，后续剧情未完待续。' },
    kb8: { name: '水星码头', planet: 'kamble', chapter: '第十九段 · 玫瑰之战', bg: 'kb_dock', d: '想让坎伯兰星活下去，就只能打败那团星云。这一次，Cumber 也站在了码头上。', after: 'kb7', fpart: 'story' },   // 2026-11-01：第二章最后一段
    kb7: { name: '水星码头', planet: 'kamble', chapter: '第十八段 · 星云显现', bg: 'kb_dock', d: '奥多亚克被击退了。回到码头的时候，一行人以为一切都尘埃落定了……', after: 'kb6', fpart: 'story',
      need: function () { return (acc.kbwK | 0) >= KBW.need || prog('kb7').at > 0; }, get needText() { return '在「坎伯兰星保卫战」里累计击破 ' + KBW.need + ' 只奥多亚克（' + Math.min(KBW.need, acc.kbwK | 0) + ' / ' + KBW.need + '）'; } },
    kb6: { name: '古代神殿', planet: 'kamble', chapter: '第十七段 · Cumberland', bg: 'kb_temple', d: '巨大的水蛇卷着一行人，游进了深海里的一座「神殿」。', after: 'kb5', fpart: 'story' },
    mmTrial: { name: '古城防卫部', planet: 'jingchu', dept: '襄阳', chapter: '活动任务 · 明明教官的试炼', side: true, event: true, bg: 'bridge_p', d: '明明教官说，要带大家去一个「好地方」。读完后开放活动「明明教官的试炼」。', after: 'flora7', pos: [42, 60] },   // 2026-10-24：读完即完成任务，送 500 明明代币
    tea: { name: '陆羽茶室', planet: 'jingchu', dept: '天门', chapter: '支线 · 陆羽茶室', side: true, bg: 'tea_p', d: '从芙罗拉星回来后，舰上要给第一支地面小队分配休息舱。读完后开放你自己的「茶室」（家园）。', after: 'flora1', pos: [50, 84] },
    mingming: { name: '古城防卫部', planet: 'jingchu', dept: '襄阳', chapter: '支线 · 明明教官的礼物', side: true, bg: 'bridge_p', d: '古城防卫部的明明教官听说你在黄冈秘鉴里点亮了十类精灵，想见见你。', after: 'board', pos: [48, 82], need: function () { return litCount() >= 10; }, needText: '在黄冈秘鉴中点亮 10 类精灵后开放' },
    tiger: { name: '古城防卫部', planet: 'jingchu', dept: '襄阳', chapter: '支线 · 东北来的泰戈尔', side: true, bg: 'bridge_p', d: '古城防卫部来了一只从东北招募的特殊虎系精灵，专门辅助船员训练。读完后开放BOSS「泰戈尔」的挑战。', after: 'board', pos: [30, 70] },
    tiger2: { name: '古城防卫部', planet: 'jingchu', dept: '襄阳', chapter: '支线 · 来东北试试', side: true, bg: 'bridge_p', d: '被你打败的泰戈尔一屁股坐在地上，好像有话要说……读完后开放BOSS「泰戈尔」的普通难度。', after: 'tiger', pos: [84, 72], need: function () { return bossWon('tiger'); }, needText: '击败简单难度的泰戈尔后开放' },
    fl_chal: { name: '古城防卫部', planet: 'jingchu', dept: '襄阳', chapter: '支线 · 芙罗拉星挑战', side: true, bg: 'bridge_p', d: '明明教官在芙罗拉星上划出了一条「挑战路线」，一关接一关，每关最多评三颗星。读完后开放芙罗拉星的「挑战」。', after: 'flora1', pos: [66, 56], endText: '「芙罗拉星 · 挑战」已开放：去星际探索 · 芙罗拉星的「挑战」页，从第一关开始。' },
    fl_chal2: { name: '挑战路线 · 第二关', planet: 'flora', chapter: '支线 · 借来的力量', side: true, bg: 'fl_lake', d: '第二关的入口前，明明教官打来了通讯。', after: 'fl_chal', need: function () { return chalStars('fl1') > 0; }, needText: '通过芙罗拉星挑战第一关', fpart: 'challenge', endText: '现在可以带助战精灵出战了。回到第二关，挑 4 只自己的精灵，再带上明明教官的赫菲斯试试吧。' },
    medal: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 授勋馆', side: true, bg: 'pod_p', d: '听说你从明明教官那里领到了董之盾，Bttp 想带你去学院部新布置好的一间展厅看看。读完后开放「授勋馆」。', after: 'mingming', pos: [50, 40] },
    rare: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 稀有精灵', side: true, bg: 'pod_p', d: 'Bttp 在黄冈秘鉴里发现了几页几乎空白的记录，想请你帮学院部找一只稀有精灵。', after: 'flora1', pos: [26, 58] },
    hiddenSk: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 隐藏技能', side: true, bg: 'pod_p', d: '你的精灵越来越强了。Bttp 说，是时候告诉你「隐藏技能」的事了。', after: 'board', need: function () { return acc.mons.some(function (m) { return m.lv >= 40; }); }, needText: '有一只精灵达到 LV40', pos: [40, 66], endText: '获得了「地球元素」×1000，已放入储存箱。在储存箱或精灵资料里，对你的初始精灵一系使用，就能解锁隐藏技能。' },
    rare_r: { name: '学院部', planet: 'jingchu', dept: '黄冈', chapter: '支线 · 稀有精灵（汇报）', side: true, bg: 'pod_p', d: '把捕捉到的稀有精灵带回学院部，向 Bttp 汇报。', after: 'rare', pos: [74, 58], need: function () { return !!rareOwned(); }, needText: '捕捉一种稀有精灵后来汇报' },
    storage: { name: '物资仓储', planet: 'jingchu', dept: '荆门', chapter: '支线 · 物资仓储', side: true, bg: 'storage_p', d: '荆楚号即将抵达芙罗拉星，新船员要去物资仓储领取探索物资。读完后，物资仓储里的「商城」开放。', after: 'board', pos: [50, 62] },
    brawl: { name: '孝感大厅', planet: 'jingchu', dept: '孝感', chapter: '支线 · 精灵大乱斗', side: true, bg: 'xiaogan', d: 'Dr.黄 在孝感大厅里鼓捣着一台新搬来的机器，听说你身边已经有 3 只精灵了，想让你试试。读完后开放「精灵大乱斗」。', after: 'xiaogan', pos: [76, 56], need: function () { return acc.mons.length >= 3; }, needText: '持有 3 只精灵后开放' },
    draft: { name: '孝感大厅', planet: 'jingchu', dept: '孝感', chapter: '支线 · 竞技征召', side: true, bg: 'xiaogan', d: 'Dr.黄 听说你已经收集了 10 种精灵，神神秘秘地说要教你一种「真正的切磋」。', after: 'xiaogan', pos: [24, 50], need: function () { return speciesN() >= 10; }, needText: '收集 10 种精灵后开放' },
    core: { name: '三峡能源核心', planet: 'jingchu', dept: '宜昌', chapter: '支线 · 三峡能源核心', side: true, bg: 'energy_core', spot: '三峡能源核心', d: '宜昌的能源核心主人日透骨消，好像有事要拜托新船员。读完后开放「星球采矿」：领挖矿钻头、挖矿、换能量。', after: 'board', pos: [32, 62] },
    spa: { name: '温泉生活区', planet: 'jingchu', dept: '咸宁', chapter: '支线 · 温泉疗养', side: true, bg: 'cabin_p', d: 'Vanber 发现荆楚号的咸宁居然藏着一片温泉疗养区，非要拉你去泡一泡。读完后开放「温泉疗养」。', after: 'flora1', pos: [30, 62] },
    plant: { name: '生态舱', planet: 'jingchu', dept: '恩施', chapter: '支线 · 伟大的种植园', side: true, bg: 'greenhouse_p', d: 'Threego 在地球上最爱种菜，被大家叫作「叶伯伯」。她把荆楚号生态舱的种植业研究了个遍，迫不及待地想带你参观。读完后开放「太空种植园」。', after: 'flora1', pos: [26, 62] },
    iceYado: { name: '永冻冰原', planet: 'white', chapter: '世界任务 · 冰封深处的小精灵？', side: true, bg: 'wh_ice', d: '在基地里做了一个下雪的梦。第二天，Jager 上尉把你派去了白之星……', after: 'flora7' },   // 2026-11-01：读完第一章后开放
    barrenMys: { name: '地下实验室', planet: 'flora', chapter: '世界任务 · 荒芜的谜团？', side: true, bg: 'fl_lab', d: 'Cumber 的话让 Bttp 一直放不下心。和她一起回芙罗拉星，查一查荒芜的来历。', after: 'kb8' },   // 2026-11-01：读完第二章后开放
    travelcat: { name: '山毛榉林', planet: 'flora', chapter: '世界任务 · 旅行猫', side: true, bg: 'fl_beech', spot: '林子深处', d: '独自在芙罗拉星做调研的你，听见山毛榉林深处传来一阵打斗声……读完后，旅行精灵叶子喵会开始在各个星球出现。', after: 'flora2' },
    xiaogan: { name: '孝感大厅', planet: 'jingchu', dept: '孝感', chapter: '支线 · 孝感大厅', side: true, bg: 'xiaogan', d: '舰上切磋对战的地方。听说那里有个奇怪的家伙在等着新船员。读完后开放「竞技对战」。', after: 'board', pos: [50, 66] }
  };
  Object.keys(RW.STORY).forEach(function (k) { if (SITES[k]) SITES[k].reward = RW.STORY[k]; });   // 奖励数额在 js/engine/rewards.js（服务器按它核对）
  // 已有画面的舰内区域；其余区域先用占位画面
  var AREA_BG = {
    宜昌: 'energy_core', 黄冈: 'pod_p', 鄂州: 'hangar_p', 孝感: 'xiaogan', 武汉: 'cockpit_p', 咸宁: 'cabin_p',
    仙桃: 'gym_p', 荆门: 'storage_p', 恩施: 'greenhouse_p', 天门: 'teahall', 随州: 'bridge2_p', 襄阳: 'bridge_p',
    十堰: 'ship_engine', 神农架: 'ship_nursery_hall', 荆州: 'ship_archive', 黄石: 'ship_workshop', 潜江: 'ship_canteen'
  };
  var BG_POS = { qiyi: '50% 42%', desert: '50% 40%', jslc: '50% 38%', street: '50% 55%', bridge: '45% 55%', tower: '50% 55%' };
  var BG_NAME = { gate: '校门', school: '校门', flag: '教学楼', garden: '牌坊花园', qiyi: '起义门', street: '彭刘杨路', bridge: '长江大桥', desert: '鸣沙山 · 月牙泉', jslc: '发射中心', tower: '发射塔', launch: '火箭升空', orbit: '地球轨道', hangar: '鄂州港 · 停泊区', cockpit_p: '武汉 · 指挥中枢', hangar_p: '鄂州港 · 停泊区', cabin_p: '温泉生活区', greenhouse_p: '太空温室', pp_lake: '熔浆大湖', pp_slag: '熔渣矿区', pp_fort: '湖心堡垒', pp_core: '炙热核心', fl_lab: '地下实验室', fl_meadow_mia: '瘴气草甸', fl_beech_mia: '瘴气丛林', gym_p: '体能馆', storage_p: '物资仓储', pod_p: '学院部 · 资料室', tea_p: '陆羽茶室 · 04 号舱', teahall: '陆羽茶室 · 大厅', bridge2_p: '编钟通讯站', bridge_p: '古城防卫部', xiaogan: '孝感大厅', paifang: '惟楚有材牌坊', hall: '报告厅', field: '操场', aerial: '校园全景' };
  // 芙罗拉星的场景名；瘴气化后的 *_mia 版本沿用同一个名字
  Object.assign(BG_NAME, { lt_field: '雷暴星尘', lt_jupiter: '巨星之下' });
  Object.assign(BG_NAME, { kb_shore: '黄昏礁滩', kb_dusk: '暮色海面', kb_wave: '巨浪', black: '', kb_dock: '水星码头', kb_isle: '冥岛', kb_lookup: '仰望水面', kb_shoal: '群灵深海', kb_temple: '古代神殿', kb_floor: '幽深地', kb_abyss: '深渊潜底' });
  Object.assign(BG_NAME, { fl_path: '林间小路', fl_lake: '草甸湖畔', fl_beech: '山毛榉林', fl_maple: '丛林边缘', fl_meadow: '草甸', fl_sun: '丛林深处', fl_salt: '盐碱地', fl_village: '叶之村落', fl_horizon: '草甸尽头', fl_jungle_corrupt: '瘴气丛林' });
  Object.assign(BG_NAME, { hl_castle: '圣诞城堡', hl_cabin: '秘密小屋', hl_shop: '杂货铺', hl_wonderland: '圣诞仙境', hl_highland: '格伦高地' });
  Object.keys(BG_NAME).forEach(function (k) { if (BG[k + '_mia']) BG_NAME[k + '_mia'] = BG_NAME[k]; });
  // 角色（立绘为占位）
  // 玩家性格平和友善，习惯观察、询问和推理；对白避免责问、催促或嘲讽。
  var CAST = {
    p: { name: function () { return acc.name; }, color: '#c42f3a', tall: 0.92, get img() { return playerArt(); } },   // 主角立绘按性别：pm 男主 / pf 女主（差分见 CHARS 的 pm_xxx）
    v: { name: function () { return 'Vanber'; }, color: '#2a4ca0', tall: 0.8, img: 'vanber' },   // 差分：sweat 无语、shock 惊讶、smile 笑、shy 慌张
    z: { name: function () { return '张卫国'; }, color: '#5b5866', tall: 1.0, img: 'zwg' },
    t: { name: function () { return 'Threego'; }, color: '#6f8f2a', tall: 1.0, img: 'threego' },
    y: { name: function () { return '点点'; }, color: '#b0603a', tall: 1.0, img: 'dd' },
    b: { name: function () { return 'Bttp'; }, color: '#7a5a7e', tall: 1.0, img: 'bttp' },
    h: { name: function () { return 'Dr.黄'; }, color: '#a8841f', tall: 1.0, img: 'drh' },
    ai: { name: function () { return '舰载广播'; }, color: '#2a7bd8' },
    mm: { name: function () { return '明明教官'; }, color: '#4a6a8a', tall: 1.0, img: 'mm' },   // 2026-10-24：暂定立绘
    tg: { name: function () { return '泰戈尔'; }, color: '#b0702a', tall: 0.92, spr: 'tagore' },
    yd: { name: function () { return '亚哆'; }, color: '#5b8fb8', tall: 0.55, spr: 'wild', sprLv: 15 },   // 2026-11-01：冰层里救出来的亚哆
    kr: { name: function () { return '卡罗'; }, color: '#4f9159', tall: 0.55, spr: 'wind', sprLv: 3 },     // 戴上精灵翻译器之后能听懂的卡罗
    kl: { name: function () { return '卡莱'; }, color: '#3f6d3a', tall: 0.7, spr: 'kaleo', sprLv: 15 },
    lc: { name: function () { return '叶子喵'; }, color: '#5f9a3e', tall: 0.8, spr: 'leafcat', sprLv: 30 },   // 世界任务「旅行猫」里的叶子喵（戴着翻译器能听懂）
    hf: { name: function () { return '赫菲斯'; }, color: '#b04d2a', tall: 0.7, spr: 'hephaestus', sprLv: 25 },
    tk: { name: function () { return '米饭火鸡'; }, color: '#a76b2c', tall: 0.55, spr: 'turkey', sprLv: 1 },
    cy: { name: function () { return '辰爷'; }, color: '#3a4a66', tall: 1.0, img: 'cy' },
    hw: { name: function () { return '荒芜'; }, color: '#5a3d6e', tall: 0.95, spr: 'barren', sprLv: 30 },
    r: { name: function () { return '日透骨消'; }, color: '#5a6a8a', tall: 1.0, img: 'rtg' },   // 三峡能源核心主人
    ms: { name: function () { return '玛西'; }, color: '#8a5a9a', tall: 0.55, spr: 'mush', sprLv: 10 },
    cx: { name: function () { return '？？？'; }, color: '#4f7aa8', tall: 1.0, img: 'cumber', sil: true },   // Cumber 现身前的黑色剪影
    cb: { name: function () { return 'Cumber'; }, color: '#4f7aa8', tall: 1.0, img: 'cumber' },   // 2026-10-31：深海基站的 Cumber（差分：oh 惊讶、smile 笑、close 闭眼、angry 生气）
    yn: { name: function () { return '一鸟'; }, color: '#5a2a3a' },   // 常春藤，辰爷的上级（只出声音，立绘待补）
    jg: { name: function () { return 'Jager 上尉'; }, color: '#3f5f7a', tall: 1.0 },   // 2026-10-31：编钟通讯站站长（立绘待补）
    sm: { name: function () { return '塞米'; }, color: '#3f8fc4', tall: 0.5, spr: 'siren', sprLv: 12 },   // 冥岛上唱歌的塞米（戴着翻译器能听懂）
    man: { name: function () { return '男人'; }, color: '#6a6a6a' },
    wom: { name: function () { return '女人'; }, color: '#8a6a7a' }   // 戴着翻译器能听懂的玛西（第八段）   // 「常春藤怀克」，常春藤组织的特工（第八段登场）
  };
  var SCRIPT = STORY_SCRIPT;   // 剧本内容见 js/data/story.js
  function unlocked(id) { var S = SITES[id], a = S.after; return (!a || prog(a).done) && (!S.need || S.need()); }
  // 稀有精灵：野外精灵表里标了 rare 的种类
  // 三主宠虽然也在野外以稀有精灵出现，但开局就有一只，不算支线「稀有精灵」要找的那种
  // （rareList 见上方说明）
  function rareList() { var R = []; for (var k in WILD) WILD[k].forEach(function (w) { if (w.rare && w.sid !== acc.starter && R.indexOf(w.sid) < 0) R.push(w.sid); }); return R; }
  function rareOwned() { var R = rareList(); return acc.mons.filter(function (m) { return R.indexOf(m.sid) >= 0; })[0] || null; }
  // 稀有精灵：野外表里标了 rare 的种类。三主宠也算，但这个账号开局选的那只不算。拥有几类按种类去重
  function rareKinds() { var R = rareList(), o = {}; acc.mons.forEach(function (m) { if (R.indexOf(m.sid) >= 0) o[m.sid] = 1; }); return Object.keys(o).length; }
  function planetOpen(P) { if (P.id === 'helena') return PVE.helenaOpen(acc); return !P.soon && (!P.after || prog(P.after).done); }   // soon：已经放上星图，内容还没做
  var UNLOCK = { core: '星球采矿', xiaogan: '竞技对战', academy: '黄冈秘鉴', storage: '商城', tea: '茶室', brawl: '精灵大乱斗', tiger2: '泰戈尔 · 普通难度', fl_chal: '芙罗拉星 · 挑战', fl_chal2: '助战精灵', plant: '太空种植园', medal: '授勋馆', spa: '温泉疗养' };
  function brawlOpen() { return !!(acc && acc.story && acc.story.brawl && acc.story.brawl.done); }
  function brawlPlayed() { return !!(acc && acc.stats && acc.stats.brawls > 0); }
  // 平衡模式切磋统一的等级；拥有的精灵种类数（「收集」）；是否参加过竞技征召
  var BAL_LV = 60;
  function speciesN() { var o = {}; (acc ? acc.mons : []).forEach(function (m) { o[m.sid] = 1; }); return Object.keys(o).length; }
  function draftPlayed() { return !!(acc && acc.stats && acc.stats.drafts > 0); }
  function homeOpen() { return !!(acc && acc.story && acc.story.tea && acc.story.tea.done); }
  // 茶室里展示的精灵：[{ u, t: 放出来的时间 }]
  function home() {
    if (!acc.home) acc.home = { name: '我的基地', mons: [] };
    if (acc.home.name === '陆羽茶室') acc.home.name = '我的基地';   // 2026-10-31：茶室改成基地，没改过名的换成新名字
    acc.home.mons = acc.home.mons.map(function (x) { return typeof x === 'number' ? { u: x, t: Date.now() } : x; }).filter(function (x) { return mon(x.u); });
    return acc.home;
  }
  // 太空种植园：读完支线「伟大的种植园」后开放；这条支线上线前已经在种的老玩家照常能进
  function farmOpen() { return GROW.farmOpen(acc); }
  function shopOpen() { return !!(acc && acc.story && acc.story.storage && acc.story.storage.done); }
  function dexOpen() { return !!(acc && acc.story && acc.story.academy && acc.story.academy.done); }
  function arenaOpen() { return !!(acc && acc.story && acc.story.xiaogan && acc.story.xiaogan.done); }
  /* 主线章节：一个章节的剧情全部读完后，额外发一份章节大奖（每个存档一次，记在 acc.chapters）
   * wip 表示这一章还没写完（未完待续），写完之前不算通关 */
  var CHAPTERS = STY.CHAPTERS.map(function (C) {
    return Object.assign({ reward: Object.assign({ background: C.background }, RW.CHAPTER[C.id]) }, C);
  });
  function chapterOf(site) { return CHAPTERS.filter(function (C) { return C.sites.indexOf(site) >= 0; })[0] || null; }
  function chapterGot(id) { return !!(acc && acc.chapters && acc.chapters[id]); }
  // 剧情里拿到的东西（如 Threego 的封口费），每个存档只给一次
  function storyGive(site, g, tries) {   // 走交易（js/engine/story.js）：每个存档只给一次
    var pr = prog(site); if (pr.gave && pr.gave[g.id]) return false;
    txRun('story', { a: 'give', site: site, id: g.id }, function () { if (ready()) renderRes(); }, function (err) { if (err === '' && (tries || 0) < 20) setTimeout(function () { storyGive(site, g, (tries || 0) + 1); }, 300); });
    return true;
  }
  // 旧存档的补发：主线奖励调整的差额、物资仓储新增的道具、读完却没发过的奖励、章节大奖等（规则在 js/engine/story.js，先在本机试算，有要补的才去服务器结算）
  var storyFixBusy = false;
  function storyFix() {
    if (storyFixBusy || !ready() || !acc.introDone) return;
    var C = JSON.parse(JSON.stringify(acc)); STY.legacy(C, Date.now());
    if (JSON.stringify(C) === JSON.stringify(acc)) return;
    storyFixBusy = true;
    txRun('story', { a: 'fix' }, function (r) {
      storyFixBusy = false; var f = r.fix || {}; renderRes();
      var bits = []; if (f.exp) bits.push('累积经验 ×' + fmt(f.exp)); if (f.energy) bits.push('能量 ×' + fmt(f.energy)); for (var k in f.items || {}) bits.push(itemName(k) + ' ×' + f.items[k]);
      if (bits.length) setTimeout(function () { toast('剧情奖励补发：' + bits.join('、') + '。'); }, 600);
    }, function () { storyFixBusy = false; });
  }
  function giveItems(o) { if (o) earn('misc', '', { items: o }); }   // 旧写法：新代码请直接用 earn，写明来源
  function rwList(R) {
    var a = [R.exp ? '累积经验 ×' + fmt(R.exp) : '', R.energy ? '能量 ×' + fmt(R.energy) : '', R.bgm ? '基地音乐「' + bgmName(R.bgm) + '」' : ''];
    if (R.items) for (var k in R.items) a.push(itemName(k) + ' ×' + R.items[k]);
    if (R.background) a.push('装扮背景「' + R.background.name + '」');
    if (R.wardrobe === WARDROBE.DIVE_HELMET.id) a.push('头部装扮「' + WARDROBE.DIVE_HELMET.name + '」');
    if (R.title) a.push('称号「' + TITLES.filter(function (x) { return x.id === R.title; })[0].n + '」');
    if (R.mon) a.push(R.mon);
    (R.gift || []).forEach(function (g) { a.push(form(g).name + ' LV' + g.lv); });
    return a.filter(Boolean);
  }
  var PM = { panel: null, helpers: false, challenge: null, story: null, storyScroll: 0, atlasMiasma: false, last: {} };
  var ex = { view: 'planets', starMap: 'mayar', planet: 'earth', site: null, mode: null, host: null, i: 0, typing: false, auto: false, skip: false, timer: null, tick: null, full: '', log: [], pickSel: null };
  function story() { if (!acc.story) acc.story = {}; return acc.story; }
  function prog(site) { var st = story(); if (!st[site]) st[site] = { at: 0, done: false, ch: null }; return st[site]; }
  function monName(sid) { return sid ? form({ sid: sid, lv: START_LV }).name : '精灵'; }
  function starterName() { var m = acc.mons.filter(function (x) { return x.sid === acc.starter; })[0]; return m ? form(m).name : monName(acc.starter); }
  function fill(t) {
    var rm = t.indexOf('{rare}') >= 0 && rareOwned();
    if (rm) t = t.replace(/\{rare\}/g, form(rm).name);
    return t.replace(/\{name\}/g, acc.name).replace(/\{starter\}/g, starterName()).replace(/\{rival\}/g, monName(acc.rival))
      .replace(/\{type\}/g, acc.starter ? SPMAP[acc.starter].types[0] : '').replace(/\{rtype\}/g, acc.rival ? SPMAP[acc.rival].types[0] : '');
  }
  // 立绘差分：剧本某一句写 f: { t: 'smile' }，就换成 CHARS['threego_shy']；没有这张图时用默认立绘
  var FACE_KEY = { t: 'threego', y: 'dd', b: 'bttp', h: 'drh' };
  function standee(k, face) {
    if (CAST[k].spr) return '<img class="vn-art vn-mon" src="' + (CAST[k].sprLv ? form({ sid: CAST[k].spr, lv: CAST[k].sprLv }).img : SPRITES[CAST[k].spr]) + '" alt="" style="height:' + (CAST[k].tall * 100) + '%">';   // 精灵出场：直接用精灵立绘
    if (CAST[k].img) { var src = (face && CHARS[(FACE_KEY[k] || CAST[k].img) + '_' + face]) || CHARS[CAST[k].img]; return '<img class="vn-art" src="' + src + '" alt="" style="height:' + (CAST[k].tall * 100) + '%' + (CAST[k].sil ? ';filter:brightness(0) drop-shadow(0 0 6px rgba(120,190,255,.6))' : '') + '">'; }
    var c = CAST[k], col = c.color, head = 'M100 18c34 0 52 26 52 58s-20 60-52 60-52-28-52-60 18-58 52-58z', body = 'M40 420c-6-80 -8-150 14-200 14-32 34-50 46-54 12 4 32 22 46 54 22 50 20 120 14 200z';
    return '<svg viewBox="0 0 200 420" aria-hidden="true" style="height:' + (c.tall * 100) + '%"><g stroke="#23222b" stroke-width="4" stroke-linejoin="round">' +
      '<path d="' + body + '" fill="#fbfaf3" fill-opacity=".94"/><path d="' + body + '" fill="' + col + '" fill-opacity=".22" stroke-dasharray="11 7"/>' +
      '<path d="' + head + '" fill="#fbfaf3" fill-opacity=".94"/><path d="' + head + '" fill="' + col + '" fill-opacity=".22" stroke-dasharray="11 7"/></g>' +
      '<text x="100" y="86" text-anchor="middle" font-size="40" fill="' + col + '" font-family="Long Cang, KaiTi, cursive">?</text>' +
      '<text x="100" y="250" text-anchor="middle" font-size="22" fill="#75737e" font-family="-apple-system, PingFang SC, sans-serif">立绘占位</text></svg>';
  }
  // 主角的表情：这一句没写 f.p 时，沿用前面几句（最多往回 4 句）里最近的表情，免得别人说话时主角一直是默认的笑脸。
  // 遇到换背景、或者主角自己说了一句没写表情的话，就回到默认立绘。
  function pFace(arr, i) {
    for (var j = i; j >= 0 && j >= i - 4; j--) {
      var s = arr[j];
      if (s.f && s.f.p !== undefined) return s.f.p;
      if (j < i && (s.bg || s.s === 'p')) return null;
    }
    return null;
  }
  function skipStep(st, p) { return (st.only && st.only !== p.ch) || (st.pick && acc.starter) || (st.res && st.res !== (p.bt === 'win' ? 'win' : 'lose')); }
  // 剧情对战的对手配置
  // 剧情对战的对手配置在 js/engine/pve.js（服务器和浏览器共用，2026-10-25）
  var LEAF_ALLY = PVE.LEAF_ALLY, FIGHTS = PVE.FIGHTS;
  function storyMon(m) { return ACC.battleMon(acc, m); }
  // F.pteam：剧情限定，用一支固定的队伍代替玩家自己的配队出战（如操控 Threego 的精灵），不计入经验/学习力
  // F.allyMon：在玩家自己配队的最后加一只固定的助战精灵（如旅行叶子喵），本场战斗结束后也不计入经验/学习力；写法和 F.team 的项一样
  // F.team：精灵数组，或一个返回精灵数组的函数（用于体力/等级要跟玩家首发精灵联动的BOSS，如瘴气玛西露姆）
  // F.team / F.allyMon 的每一项：sid、lv 之外，还可以给 moves（固定技能表）、boss（见 battle.js 的 BOSS_FX）、maxhp（固定体力）、nick（显示名）、img（立绘）、miasma
  function fightTeam(F) { return PVE.fightTeam(F, acc); }
  function resolveFoeEntry(x) { return PVE.resolveFoeEntry(x, Math.random); }
  function startFight(key) {
    var F = FIGHTS[key], team, realN, allyFirst = false;
    if (srvMode()) {
      var host0 = ex.host, cuts0 = (F.cuts || []).map(function (c) { return { hp: c.hp, lines: c.lines.map(function (L) { return { n: L.s === 'n' ? '' : CAST[L.s].name(), t: fill(L.t) }; }) }; });
      return pveRemote('story', { key: key, allyOff: !!ex.allyOff, site: ex.site }, { bg: F.bg ? fightBg(F.bg) : null, corrupt: !!F.corrupt, cuts: cuts0, env: F.env || null,
        pre: function () { host0.hidden = true; if (ex.mode === 'replay') $('pg-explore').hidden = true; } }, function (e, res) {
        var r = e && e.rep, bt = r ? r.res : res;
        if (r && r.own) { var got = xpMsg(r.xp); dailyHit('pve'); if (got.length) toast(got.join('')); }
        ex.fighting = false; document.body.classList.remove('story-fight');
        if (bt !== 'void') prog(ex.site).bt = bt;
        save();
        $('pg-arena').hidden = page !== 'arena' || ex.mode === 'intro' || ex.mode === 'replay';
        host0.hidden = false; if (ex.mode === 'replay') $('pg-explore').hidden = false;
        if (bt === 'void') { toast('这场对战作废了，重新开始这一战吧。'); renderVN(); syncBattle(); return; }
        if (F.mustWin && bt !== 'win') { toast('没能打倒' + (F.foe || '对手') + '……调整一下配队，再来一次吧。'); renderVN(); syncBattle(); return; }   // mustWin：必须打赢才能往下读（第十九段）
        ex.i++; renderVN(); syncBattle(); HSVIEW.to(0, HSVIEW.top(host0) - 8);
      });
    }
    if (F.pteam) {
      team = F.pteam.map(function (x) { return { id: x.sid, lv: x.lv, moves: x.moves || defaultMoves(x.sid, x.lv), nick: x.nick, img: x.img || formImg(SPMAP[x.sid], x.st != null ? x.st : stageOf(SPMAP[x.sid], x.lv)), boss: x.boss ? JSON.parse(JSON.stringify(x.boss)) : undefined }; });
      realN = 0;
    } else {
      team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
      if (!team.length) team = acc.mons.slice(0, 1);
      team = team.slice(0, TEAM_SIZE).map(storyMon);
      realN = team.length;
      if (F.allyMon && !(F.allyOpt && ex.allyOff)) { team = [resolveFoeEntry(F.allyMon)].concat(team.slice(0, TEAM_SIZE - 1)); realN = team.length - 1; allyFirst = true; }   // 助战精灵默认首发   // allyOpt：助战可选，开战前在对战卡上勾选（默认带上）
    }
    var a = fightTeam(F).map(resolveFoeEntry);
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    var host = ex.host; host.hidden = true;
    if (ex.mode === 'replay') $('pg-explore').hidden = true;
    $('pg-arena').hidden = false;
    // F.bgm：这一战的专属战斗曲（不先放遇敌曲）；F.preStrike：对方偷袭，开场先出一招；F.cuts：对方体力降到某个数值以下时插播对话（见 battle-ui.js）
    var cuts = (F.cuts || []).map(function (c) { return { hp: c.hp, lines: c.lines.map(function (L) { return { n: L.s === 'n' ? '' : CAST[L.s].name(), t: fill(L.t) }; }) }; });
    window.HSBATTLE.start({ p: team, a: a, foe: F.foe, items: invCopy(), env: F.env || null, bg: F.bg ? fightBg(F.bg) : null, corrupt: !!F.corrupt, bgm: F.bgm || null, bgmDirect: !!F.bgm, preStrike: !!F.preStrike, cuts: cuts, onItem: useInv, onEnd: function (res, seen, downs) {
      if (realN > 0) {
        var o0 = allyFirst ? 1 : 0, got = battleRewards(team.slice(o0, o0 + realN), (seen || []).slice(o0, o0 + realN), downs);   // 助战精灵不拿经验
        dailyHit('pve');
        if (got.length) toast(got.join(''));
      }
      ex.fighting = false; document.body.classList.remove('story-fight'); prog(ex.site).bt = res; save();
      $('pg-arena').hidden = page !== 'arena' || ex.mode === 'intro' || ex.mode === 'replay';
      host.hidden = false; if (ex.mode === 'replay') $('pg-explore').hidden = false;
      if (F.mustWin && res !== 'win') { toast('没能打倒' + (F.foe || '对手') + '……调整一下配队，再来一次吧。'); renderVN(); syncBattle(); return; }
      ex.i++; renderVN(); syncBattle(); HSVIEW.to(0, HSVIEW.top(host) - 8);
    } });
  }
  function stepAt(i) { var arr = SCRIPT[ex.site], p = prog(ex.site); while (i < arr.length && skipStep(arr[i], p)) i++; return i; }
  function carry(i, key, def) { var arr = SCRIPT[ex.site], p = prog(ex.site), v = def; for (var k = 0; k <= i && k < arr.length; k++) if (arr[k][key] !== undefined && !(arr[k].only && arr[k].only !== p.ch)) v = arr[k][key]; return v; }

  function renderExplore() {
    if (ex.view !== 'endless' && $('en-modal')) enModalOff();
    if (ex.shipBack && !shipBackOn()) ex.shipBack = null;
    navSync();
    if (ex.mode === 'intro') return;
    if (typeof SPA !== 'undefined' && SPA.on && ex.view !== 'spa') { var pend = Object.assign({}, ex); ex.view = 'spa'; ex.area = '咸宁'; renderSpa(); spaLeaveAsk(function () { Object.assign(ex, pend); renderExplore(); }); return; }   // 正在泡温泉：离开前先确认
    stopTimers(); setTimeout(bgmScene, 0);
    var el = $('pg-explore');
    if (ex.view === 'vn') { renderVN(); return; }
    if (ex.view === 'sites' && ex.planet === 'earth') { ex.view = 'planets'; ex.starMap = 'earth'; el.innerHTML = starMapHTML(); openEarthStoryPlace(ex.site); return; }
    if (ex.view === 'earthPlace') { el.innerHTML = earthPlaceHTML(); return; }
    if (ex.view === 'sites' && planetOf(ex.planet) && planetOf(ex.planet).wild) {
      var wanted = ex.fpart; ex.fpart = null; ex.view = 'planets'; ex.starMap = 'mayar'; el.innerHTML = starMapHTML();
      planetMapEnter(ex.planet, null, null, ['story', 'challenge', 'task', 'map'].indexOf(wanted) >= 0 ? wanted : null); return;
    }
    if (ex.view === 'field') { renderField(); return; }
    if (ex.view === 'area') { renderArea(); return; }
    if (ex.view === 'quests') ex.view = 'planets';   // 任务面板已经移到顶栏
    if (ex.view === 'home') { if (homeOpen()) { renderHome(); return; } ex.view = 'area'; renderArea(); return; }
    if (ex.view === 'boss') { if (bossOpen(ex.boss)) { renderBoss(); return; } ex.view = 'planets'; }
    if (ex.view === 'bosshub') { renderBossHub(); return; }
    if (ex.view === 'weekly') { if (weeklyOpen()) { ex.boss = curWk().boss; renderBoss(true); return; } ex.view = 'planets'; }
    if (ex.view !== 'archive' && ex.arcPlay) arcStop();
    if (ex.view === 'archive') { renderArchive(); return; }
    if (ex.view === 'mmArena') { if (mmOpen()) { renderMmArena(); return; } ex.view = 'planets'; }
    if (ex.view === 'mmGacha') { if (mmLive() && (acc.mm || mmOpen())) { renderMmGacha(); return; } ex.view = 'planets'; }
    if (ex.view === 'wkhub') { if (weeklyOpen()) { renderWkHub(); return; } ex.view = 'planets'; }
    if (ex.view === 'ewk') { if (weeklyOpen() && ewkType(ex.ewkT)) { renderEwk(); return; } ex.view = 'planets'; }
    if (ex.view === 'room') { if (homeOpen()) { renderRoom(); return; } ex.view = 'area'; renderArea(); return; }
    if (ex.view === 'teashop') { if (homeOpen()) { renderTeaShop(); return; } ex.view = 'area'; renderArea(); return; }
    if (ex.view === 'baseshop') { if (homeOpen()) { renderBaseShop(); return; } ex.view = 'area'; renderArea(); return; }
    if (ex.view === 'shop') { if (shopOpen()) { renderShop(); return; } ex.view = 'area'; renderArea(); return; }
    if (ex.view === 'forge') { renderForge(); return; }
    if (ex.view === 'summon') { renderSummon(); return; }
    if (ex.view === 'endless') { renderEndless(); return; }
    if (ex.view === 'nursery') { renderNursery(); return; }
    if (ex.view === 'medal') { if (medalOpen()) { renderMedal(); return; } ex.view = 'area'; ex.area = '黄冈'; }
    if (ex.view === 'farm') { if (farmOpen()) { renderFarm(); return; } ex.view = 'area'; ex.area = '恩施'; }
    if (ex.view === 'seedshop') { if (farmOpen()) { renderSeedShop(); return; } ex.view = 'area'; ex.area = '恩施'; }
    if (ex.view === 'spa') { if (spaOpen()) { renderSpa(); return; } ex.view = 'area'; ex.area = '咸宁'; }
    if (ex.view === 'planets') { el.innerHTML = starMapHTML(); return; }
    var P = planetOf(ex.planet);
    if (P.sarena) { goContest(); return; }
    el.innerHTML = planetSitesHTML(P);
  }
  function planetSitesHTML(P) {
    var html = '';
    if (P.ship) return shipMap();
    html += '<div class="crumb"><button type="button" class="btn ghost" id="ex-back">‹ ' + (P.inStation ? '返回空间站' : SHIP_SIDE[P.id] ? '返回飞船终端' : '返回星图') + '</button><b>' + (P.inStation ? '空间站 · ' : MAYAR[P.id] ? '马亚尔星系 · ' : '') + P.name + '</b></div>';
    if (P.wild) return html + (P.id === 'flora' ? floraPage() : wildPage(P));
    if (P.tower) return html + towerPage();
    if (P.station) return '<div class="station-page">' + html + '<div class="planets">' + planetCard(planetOf('tower')) + '<button type="button" class="planet" data-endless="1"><span class="mm-ic">♾</span><span class="pn">无尽作战</span><span class="hint">挑战关卡、构筑阵容与无尽代币商店</span><span class="pc">已解锁难度 ' + EN.rec(acc).maxD + ' / ' + EN.D_MAX + '</span></button>' + (prog('flora7').done && mmLive() ? '<button type="button" class="planet' + (mmOpen() ? '' : ' locked') + '"' + (mmOpen() ? ' data-mmarena="1"' : ' disabled') + '><span class="tape l"></span><span class="mm-ic" aria-hidden="true">🛰</span><span class="pn">全息作战场地<span class="chip ptype">限时</span></span><span class="hint">明明教官安置的全息作战场地。活动「明明教官的试炼」期间开放。</span><span class="pc">' + (mmOpen() ? '明明代币 ' + fmt(acc.items.mmTok || 0) + ' · ' + mmLeftText() : '先完成活动任务「明明教官的试炼」') + '</span></button>' : '') + '</div></div>';
    html += '<div class="sites">' + P.sites.map(function (id) {
      var S = SITES[id], pr = prog(id), started = pr.at > 0 && !pr.done, open = unlocked(id);
      var rw = S.reward ? '<p class="hint">首次读完奖励：' + rwList(S.reward).filter(Boolean).join('、') + (UNLOCK[id] ? '，并开放' + UNLOCK[id] : '') + (pr.rewarded ? '（已领取）' : '') + '</p>' : '';
      return '<article class="site' + (open ? '' : ' locked') + '"><span class="tape r"></span><div class="site-img"><img src="' + BG[S.bg] + '" alt="' + S.name + '" style="object-position:' + (BG_POS[S.bg] || '50% 60%') + '"></div><div class="site-txt">' +
        '<span class="sc-tag' + (S.side ? ' side' : '') + '">' + S.chapter + '</span><h3>' + S.name + '</h3><p class="hint">' + S.d + '</p>' + rw +
        '<p class="site-st ' + (pr.done ? 'blue' : started ? 'red' : '') + '">' + (!open ? '读完「' + SITES[S.after].chapter.split(' · ')[1] + '」后解锁' : pr.done ? '已读完' : started ? '读到一半' : '未读') + '</p>' +
        '<div class="site-act">' + (!open ? '' : started ? '<button type="button" class="btn primary" data-go="' + id + '" data-from="cont">继续剧情</button><button type="button" class="btn" data-go="' + id + '" data-from="0">从头开始</button>'
          : '<button type="button" class="btn primary" data-go="' + id + '" data-from="0">' + (pr.done ? '重温剧情' : '进入') + '</button>') + '</div></div></article>';
    }).join('') + '</div>';
    return html;
  }
  function sPath(p, k) { k = k || 1; return 'M' + p.map(function (q) { return (q[0] * k).toFixed(1) + ',' + (q[1] * k).toFixed(1); }).join('L') + 'Z'; }
  function shipIcon() {
    return '<svg viewBox="-20 0 840 600" aria-hidden="true"><g transform="rotate(-8 400 300)"><path d="' + sPath(SHIP.outline) + '" transform="translate(0,22)" fill="#4b5260" stroke="#23222b" stroke-width="10"/>' +
      '<path d="' + sPath(SHIP.outline) + '" fill="#e6eaf0" stroke="#23222b" stroke-width="10" stroke-linejoin="round"/>' +
      '<path d="M60,330 C260,300 420,300 780,300 L780,330 C420,330 260,334 60,362 Z" fill="#c42f3a"/></g></svg>';
  }
  function deptOpen(n) { return n === '鄂州' || prog('board').done; }
  function deptSites(n) { return Object.keys(SITES).filter(function (id) { return SITES[id].dept === n; }); }
  function deptTodo(n) { return deptSites(n).filter(function (id) { return unlocked(id) && !prog(id).done; }).length; }
  var SHIP_LABEL_POS = { 荆州: [392, 458], 黄石: [679, 442], 鄂州: [680, 403], 武汉: [593, 381], 仙桃: [532, 433], 黄冈: [711, 344] };
  // 舰体图、区域清单和左右切换都按同一条舰内环线排列。
  function shipMap() {
    var outline = sPath(SHIP.outline), regions = SHIP_ROUTE.map(function (n) {
      return SHIP.regions.find(function (region) { return region.n === n; });
    });
    var floors = regions.map(function (r) {
      return '<path class="deck-floor" d="' + sPath(r.p) + '"' + (deptOpen(r.n) ? ' data-deck-floor="' + r.n + '"' : '') + '/>';
    }).join('');
    var decks = regions.map(function (r) {
      var d = DEPTS[r.n], open = deptOpen(r.n), todo = open && deptTodo(r.n), pos = SHIP_LABEL_POS[r.n] || r.c, labelWidth = d[0].length * 20 + 14;
      return '<g class="dept' + (open ? ' open' : ' lockd') + '" role="button" aria-label="' + esc((open ? '前往' : '尚未开放 ') + d[0] + ' · ' + r.n + (todo ? '，有可继续的剧情' : '')) + '"' +
        (open ? ' data-area="' + r.n + '" tabindex="0"' : ' aria-disabled="true"') + '>' +
        '<title>' + esc(d[0] + ' · ' + r.n + ' · ' + d[1] + (open ? '' : '（登船后开放）')) + '</title>' +
        (pos !== r.c ? '<line class="deck-label-leader" x1="' + r.c[0] + '" y1="' + r.c[1] + '" x2="' + pos[0] + '" y2="' + pos[1] + '"/>' : '') +
        '<g class="deck-label" transform="translate(' + pos[0] + ',' + pos[1] + ')"><rect x="' + (-labelWidth / 2) + '" y="-19" width="' + labelWidth + '" height="37" rx="8"/>' +
        '<text class="dn" y="0">' + d[0] + '</text><text class="df" y="14">' + r.n + '</text>' +
        (todo ? '<circle class="deck-notice" cx="' + (labelWidth / 2 - 4) + '" cy="-15" r="5"/>' : '') + '</g></g>';
    }).join('');
    return '<div class="ship-map-page"><figure class="mayar shipmap"><div class="ship-scene"><img class="ship-space-bg" src="' + BG.mayar + '" alt="">' +
      shipQuick() + '<div class="sm-wrap"><svg class="deck-chart" viewBox="0 24 798 556" role="group" aria-label="荆楚号舰体平面图">' +
      '<defs><linearGradient id="ship-deck-plating" x2="0" y2="1"><stop stop-color="#173d52"/><stop offset="1" stop-color="#0b2238"/></linearGradient>' +
      '<pattern id="ship-deck-grid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0H22" fill="none" stroke="#8bd3e8" stroke-opacity=".14"/></pattern>' +
      '<clipPath id="ship-deck-clip"><path d="' + outline + '"/></clipPath></defs>' +
      '<g class="deck-scaffold" aria-hidden="true"><ellipse cx="414" cy="298" rx="380" ry="209" transform="rotate(-17 414 298)"/>' +
      '<ellipse cx="414" cy="298" rx="410" ry="232" transform="rotate(-17 414 298)"/></g>' +
      '<path class="deck-shadow" d="' + outline + '" transform="translate(0 11)"/><path class="deck-hull" d="' + outline + '"/>' +
      '<g clip-path="url(#ship-deck-clip)" aria-hidden="true"><rect width="800" height="600" fill="url(#ship-deck-grid)"/>' +
      '<path class="deck-route" d="' + sPath(regions.map(function (r) { return r.c; })) + '"/></g><g aria-hidden="true">' + floors + '</g>' + decks +
      '<path class="deck-rim" d="' + outline + '"/></svg></div>' + shipSide() + '</div></figure></div>';
  }
  // 舰体图上方（同一个黑框里）的快捷入口：基地、种植园、冶炼、孵化、商城（2026-10-31）
  var SHIP_QUICK = [
    { k: 'home', ic: '🏠', t: '基地', area: '天门', open: function () { return homeOpen(); }, lock: '读完天门支线「陆羽茶室」后开放' },
    { k: 'farm', ic: '🌱', t: '种植园', area: '恩施', open: function () { return farmOpen(); }, lock: '读完支线「伟大的种植园」后开放' },
    { k: 'forge', ic: '🔥', t: '冶炼', area: '黄石', open: function () { return true; } },
    { k: 'nursery', ic: '🥚', t: '保育区', area: '神农架', open: function () { return true; } },
    { k: 'shop', ic: '🛒', t: '商城', area: '荆门', open: function () { return shopOpen(); }, lock: '读完支线「物资仓储」后开放' }
  ];
  function dotHatch() { if (!acc || !acc.nursery || !Array.isArray(acc.nursery.slots)) return false; return acc.nursery.slots.some(function (x) { return !!(x && MATS[x.k] && MATS[x.k].hatch && !hatchLeft(x)); }); }
  function dotFarm() { return !!acc && farmOpen() && farm().plots.some(farmReady); }
  function dotSummon() { if (!acc) return false; var S0 = acc.sum || {}; return !warmSummonClaimed() || S0.fsDay !== ACC.dayStr(Date.now()) || (S0.free | 0) > 0; }
  var SHIP_DOTS = { nursery: dotHatch, farm: dotFarm, summon: dotSummon, forge: dotForge };
  function shipDot() { return Object.keys(SHIP_DOTS).some(function (k) { return SHIP_DOTS[k](); }); }
  // 主导航上的小红点：航行日志（没读过的）、飞船终端（有东西可以领 / 免费）
  function navDots() {
    if (!acc) return;
    var want = { log: logUnread() > 0, ship: shipDot(), christmas: CHRISTMAS.claimable(acc,Date.now()) };
    Object.keys(want).forEach(function (pg) {
      var b = document.querySelector('#mainnav .nav[data-page="' + pg + '"]'); if (!b) return;
      var d = b.querySelector('.red-dot');
      if (want[pg] && !d) b.insertAdjacentHTML('beforeend', '<i class="red-dot nav-dot" aria-label="有新内容"></i>'); else if (!want[pg] && d) d.remove();
    });
    [].forEach.call(document.querySelectorAll('[data-smq], [data-summon]'), function (b) {
      var k = b.dataset.smq || (b.dataset.summon ? 'summon' : ''), on = SHIP_DOTS[k] && SHIP_DOTS[k](), d = b.querySelector('.red-dot');
      if (on && !d) b.insertAdjacentHTML('beforeend', '<i class="red-dot" aria-label="可以领取"></i>'); else if (!on && d) d.remove();
    });
  }
  setInterval(navDots, 15000);
  function shipQuick() {
    return '<div class="sm-quick">' + SHIP_QUICK.map(function (q) { var op = q.open(); return '<button type="button" class="sm-q' + (op ? '' : ' locked') + '" data-smq="' + q.k + '"' + (op ? '' : ' title="' + q.lock + '"') + '><span>' + q.ic + '</span><b>' + q.t + '</b></button>'; }).join('') + '</div>';
  }
  function shipQuickGo(k) {
    var q = SHIP_QUICK.filter(function (x) { return x.k === k; })[0]; if (!q) return;
    if (!q.open()) { toast(q.lock); return; }
    var back = { k:q.k, y:HSVIEW.y() };
    if (k === 'nursery') { enterNursery(back); return; }
    if (k === 'forge') { enterForge(back); return; }
    ex.shipBack = back;   // 从飞船终端点进来的：返回时直接回飞船终端（2026-11-01）
    ex.view = q.k; ex.area = q.area; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
  }
  var SHIP_BACK = { home: { views: ['home'], btn: 'home-back' }, farm: { views: ['farm', 'seedshop'], btn: 'farm-back' }, forge: { views: ['forge'], btn: 'forge-back' }, nursery: { views: ['nursery'], btn: 'nursery-back' }, shop: { views: ['shop'], btn: 'ex-area' } };
  function shipBackOn() { var B = ex.shipBack && SHIP_BACK[ex.shipBack.k]; return B && B.views.indexOf(ex.view) >= 0 ? B : null; }
  if (window.MutationObserver) new MutationObserver(function () { shipBackLabel(); }).observe($('pg-explore'), { childList: true });
  function shipBackLabel() { var B = shipBackOn(); if (!B) return; var el = $(B.btn); if (el) el.textContent = '‹ 返回飞船终端'; }
  $('pg-explore').addEventListener('click', function (e) {
    var b = e.target.closest('button'), B = shipBackOn(); if (!b || !B || b.id !== B.btn) return;
    e.stopImmediatePropagation(); var y = ex.shipBack.y; ex.shipBack = null;
    ex.view = 'sites'; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, y || 0);
  }, true);
  // 舰体图右边（同一个黑框里）：空间站、太空竞技场、BOSS挑战、日常挑战（2026-10-31，从星际探索的星图页搬过来）
  function shipSide() {
    var item = function (attr, ic, t, sub, open) { return '<button type="button" class="sm-it mayar-tool' + (open ? '' : ' locked') + '" title="' + esc(t + (sub ? '：' + sub : '')) + '"' + (open ? ' ' + attr : ' disabled') + '><span class="sm-ic" aria-hidden="true">' + ic + '</span><span class="sm-t"><b>' + t + '</b></span></button>'; };
    var st = planetOf('station'), bk = Object.keys(BOSSES).filter(bossVisible), nOpen = bk.filter(bossOpen).length, wk = weeklyOpen();
    return '<div class="sm-side">' +
      item('data-planet="station"', '<img src="images/planets/station.webp" alt="">', '空间站', planetOpen(st) ? '先驱之塔 · 无尽作战 · 全息作战场地' : '读完「降临芙罗拉」后开放', planetOpen(st)) +
      item('data-goarena="1"', '⚔', '竞技对战', '孝感大厅', deptOpen('孝感')) +
      item('data-summon="1"', '<img src="images/items/saint_quartz.webp" alt="">', '召唤', '圣晶石召唤 · 友情点召唤', true) +
      item('data-bosshub="1"', '<img src="' + SPRITES[BOSSES[bk[0]].sid] + '" alt="">', 'BOSS挑战', '已开放 ' + nOpen + ' / ' + bk.length, true) +
      item('data-wkhub="1"', wk ? '<span class="sm-pm">' + permits() + '</span>' : '🔒', '日常挑战', wk ? '挑战许可 ' + permits() + ' / ' + PERMIT.max : '击败首领后开放对应的日常挑战', wk) +
      item('data-shipareas="1"', '🗺', '舰内区域', '', true) +
      '</div>';
  }
  // 舰内区域列表显示已经开放的功能。
  function areaFeats(n) {
    var out = [];
    Object.keys(BOSSES).forEach(function (k) { var B = BOSSES[k]; if (B.dept === n && bossOpen(k)) out.push('挑战' + B.name); });
    if (n === '荆门' && shopOpen()) out.push('商城', '物资兑换');
    if (n === '黄石') out.push('合成捕捉装置和药水');
    if (n === '咸宁' && spaOpen()) out.push('温泉疗养');
    if (n === '恩施' && farmOpen()) out.push('太空种植园', '种植商店');
    if (n === '黄冈') {
      out.push('背单词');
      if (medalOpen()) out.push('授勋馆');
    }
    if (n === '宜昌' && coreOpen()) out.push('星球采矿', '能量兑换');
    if (n === '神农架') out.push('孵化精元');
    if (n === '武汉') out.push('星战训练');
    if (n === '天门' && homeOpen()) out.push('我的房间', '茶室商店', '拜访船员');
    return out;
  }
  function openShipAreas(trigger) {
    if ($('ship-areas')) return;
    var rows = SHIP_ROUTE.filter(deptOpen).map(function (n) {
      var d = DEPTS[n], features = areaFeats(n);
      return '<li><button type="button" class="ship-area-row" data-area="' + n + '"><b>' + esc(d[0]) +
        '</b><span>' + esc(features.length ? features.join('、') : d[1]) + '</span><span aria-hidden="true">›</span></button></li>';
    }).join('');
    var panel = document.createElement('div'); panel.id = 'ship-areas'; panel.className = 'soc-dlg ship-areas-dialog';
    panel.innerHTML = '<section class="soc-box ship-areas-box" role="dialog" aria-modal="true" aria-labelledby="ship-areas-title">' +
      '<header><h2 id="ship-areas-title">舰内区域</h2><button type="button" class="btn ghost" data-shipareasclose>关闭</button></header>' +
      '<div class="ship-areas-list">' + (rows ? '<ul>' + rows + '</ul>' : '<p class="hint">暂时还没有可以去的区域。</p>') + '</div></section>';
    function close() { panel.remove(); trigger.focus({ preventScroll: true }); }
    panel.addEventListener('click', function (e) { if (e.target === panel || e.target.closest('[data-shipareasclose]')) close(); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    $('pg-explore').appendChild(panel); panel.querySelector('[data-shipareasclose]').focus();
  }
  function adjacentDeck(n, step) {
    var index = SHIP_ROUTE.indexOf(n), count = SHIP_ROUTE.length;
    return index < 0 ? null : SHIP_ROUTE[(index + step + count) % count];
  }
  function shipWalkArrows(n) {
    return [-1, 1].map(function (step) {
      var next = adjacentDeck(n, step), open = deptOpen(next), name = DEPTS[next][0] + ' · ' + next;
      return '<button type="button" class="wf-arrow ship-walk-arrow ' + (step < 0 ? 'l' : 'r') + '" data-ship-step="' + step +
        '" aria-label="前往' + name + '" title="' + name + (open ? '' : '（登船后开放）') + '"' + (open ? '' : ' disabled') +
        '>' + (step < 0 ? '‹' : '›') + '</button>';
    }).join('');
  }
  // 区域：传送过来后，点击场景里的剧情点开始剧情
  function renderArea() {
    var n = ex.area, d = DEPTS[n], bg = AREA_BG[n], ids = deptSites(n);
    if (n === '孝感') { enterArena(); return; }
    var mk = ids.map(function (id) {
      var S = SITES[id], pr = prog(id), open = unlocked(id), started = pr.at > 0 && !pr.done, pos = S.pos || [50, 60];
      var st = !open ? (S.need && prog(S.after).done ? S.needText : '读完「' + SITES[S.after].chapter.split(' · ')[1] + '」后开放') : pr.done ? '已读完 · 点击重温' : started ? '读到一半 · 点击继续' : '点击开始';
      return '<button type="button" class="mk' + (S.side ? ' side' : '') + (pr.done ? ' done' : '') + (open ? '' : ' locked') + '"' + (open ? ' data-go="' + id + '" data-from="' + (started ? 'cont' : '0') + '"' : ' disabled') + ' style="left:' + pos[0] + '%;top:' + pos[1] + '%">' +
        '<span class="mk-dot">' + (pr.done ? '✓' : open ? '!' : '锁') + '</span><span class="mk-lab"><b>' + S.chapter + '</b><small>' + st + '</small></span></button>';
    }).join('');
    $('pg-explore').innerHTML = '<section class="ship-interior ship-area-page" data-ship-deck="' + n + '" aria-label="' + d[0] + ' · ' + n + '"><div class="crumb"><button type="button" class="btn ghost" id="ex-ship">‹ 返回舰体图</button><b>荆楚号 · ' + d[0] + '</b></div>' +
      '<div class="area' + (ex.tp ? ' tp' : '') + '"><div class="area-scene">' +
      '<img src="' + BG[bg] + '" alt="' + d[0] + '">' + shipWalkArrows(n) +
      mk + (n === '天门' ? hallSpots() : '') + bossSpots(n) +
      (n === '武汉' ? '<button type="button" class="mk shop" data-starflight-open style="left:66%;top:54%"><span class="mk-dot">✦</span><span class="mk-lab"><b>星战训练</b><small>弹幕飞行模拟</small></span></button>' : '') +
      (n === '黄冈' ? '<button type="button" class="mk shop" data-vocab-open aria-haspopup="dialog" style="left:75%;top:30%"><span class="mk-dot" aria-hidden="true">词</span><span class="mk-lab"><b>背单词</b></span></button>' : '') +
      (n === '荆门' ? '<button type="button" class="mk shop' + (shopOpen() ? '' : ' locked') + '"' + (shopOpen() ? ' data-shop="1"' : ' disabled') + ' style="left:74%;top:40%"><span class="mk-dot">' + (shopOpen() ? '商' : '锁') + '</span><span class="mk-lab"><b>商城 · 物资兑换</b><small>' + (shopOpen() ? '普通捕捉装置和补药' : '读完「物资仓储」支线后开放') + '</small></span></button>' : '') +
      (n === '黄石' ? '<button type="button" class="mk shop" data-forge="1" style="left:50%;top:58%"><span class="mk-dot">炼</span><span class="mk-lab"><b>冶炼坊</b><small>合成捕捉装置、hp药水等</small></span></button>' : '') +
      (n === '咸宁' ? '<button type="button" class="mk shop' + (spaOpen() ? '' : ' locked') + '"' + (spaOpen() ? ' data-spa="1"' : ' disabled') + ' style="left:66%;top:52%"><span class="mk-dot">' + (spaOpen() ? '泉' : '锁') + '</span><span class="mk-lab"><b>温泉疗养</b><small>' + (spaOpen() ? spaSummary() : '读完支线「温泉疗养」后开放') + '</small></span></button>' : '') +
      (n === '恩施' ? '<button type="button" class="mk shop' + (farmOpen() ? '' : ' locked') + '"' + (farmOpen() ? ' data-farm="1"' : ' disabled') + ' style="left:62%;top:58%"><span class="mk-dot">' + (farmOpen() ? '种' : '锁') + '</span><span class="mk-lab"><b>太空种植园</b><small>' + (farmOpen() ? '种药草和活力花，做血药和 PP 药水' : '读完支线「伟大的种植园」后开放') + '</small></span></button>' +
        '<button type="button" class="mk shop' + (farmOpen() ? '' : ' locked') + '"' + (farmOpen() ? ' data-seedshop="1"' : ' disabled') + ' style="left:30%;top:44%"><span class="mk-dot">' + (farmOpen() ? '籽' : '锁') + '</span><span class="mk-lab"><b>种植商店</b><small>' + (farmOpen() ? '种子与肥料' : '读完支线「伟大的种植园」后开放') + '</small></span></button>' : '') +
      (n === '黄冈' ? '<button type="button" class="mk shop' + (medalOpen() ? '' : ' locked') + '"' + (medalOpen() ? ' data-medal="1"' : ' disabled') + ' style="left:50%;top:18%"><span class="mk-dot">' + (medalOpen() ? '勋' : '锁') + '</span><span class="mk-lab"><b>授勋馆</b><small>' + (medalOpen() ? '所有称号和获得方式' : '读完支线「授勋馆」后开放') + '</small></span></button>' : '') +
      (n === '宜昌' ? '<button type="button" class="mk shop' + (coreOpen() ? '' : ' locked') + '"' + (coreOpen() ? ' data-core="1"' : ' disabled') + ' style="left:66%;top:50%"><span class="mk-dot">' + (coreOpen() ? '电' : '锁') + '</span><span class="mk-lab"><b>星球采矿 · 日透骨消</b><small>' + (coreOpen() ? '领钻头、修钻头、换能量' : '读完支线「三峡能源核心」后开放') + '</small></span></button>' : '') +
      (n === '神农架' ? '<button type="button" class="mk shop" data-nursery="1" style="left:50%;top:58%"><span class="mk-dot">育</span><span class="mk-lab"><b>精灵保育仓</b><small>孵化精灵的精元</small></span></button>' : '') +
      '<div class="tp-fx" aria-hidden="true"><span>传送至 ' + d[0] + '……</span></div></div></div></section>';
    ex.tp = false;
  }
  // 星图上的一张星球卡（荆楚号、空间站、地球、先驱之塔）
  function planetCard(p) {
    var n = p.sites.length, done = p.sites.filter(function (s) { return prog(s).done; }).length, open = planetOpen(p);
    return '<button type="button" class="planet' + (open ? '' : ' locked') + '" data-planet="' + p.id + '"' + (open ? '' : ' disabled') + '><span class="tape l"></span>' + (p.ship ? '<img class="ship-ic" src="' + CHARS.ship_icon + '" alt="">' : p.tower ? towerSvg() : p.sarena ? sarenaSvg() : p.station ? stationSvg() : planetSvg(p.id)) +
      '<span class="pn">' + p.name + (p.wild ? '<span class="chip ptype">' + p.ptype + '</span>' : '') + '</span><span class="hint">' + p.d + '</span><span class="pc">' + (open ? (p.sarena ? CONTEST.name + ' · ' + ({ signup: contestMe() ? '已报名' : '报名中', swiss: '瑞士轮进行中', final: '决赛进行中', done: '已结束' }[CT.data ? CT.data.status : 'signup'] || '报名中') : p.tower ? '当前第 ' + twRec().f + ' 层 · 存档点第 ' + twRec().cp + ' 层' : p.station ? '先驱之塔 · 当前第 ' + twRec().f + ' 层' : '地点 ' + n + ' 个 · 已完成 ' + done) : '读完「' + SITES[p.after].chapter.split(' · ')[1] + '」后解锁') + '</span></button>';
  }
  function sarenaSvg() {
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><ellipse cx="60" cy="78" rx="48" ry="18" fill="#5b8fd0" stroke="#23222b" stroke-width="3"/><path d="M12 78V58c0-10 22-18 48-18s48 8 48 18v20" fill="#e6eaf0" stroke="#23222b" stroke-width="3"/>' +
      '<ellipse cx="60" cy="58" rx="48" ry="18" fill="#f6e6b4" stroke="#23222b" stroke-width="3"/><ellipse cx="60" cy="58" rx="28" ry="9" fill="#c42f3a" stroke="#23222b" stroke-width="2.5"/>' +
      '<path d="M60 40V14" stroke="#23222b" stroke-width="3"/><path d="M60 14l18 6-18 6z" fill="#f2c46b" stroke="#23222b" stroke-width="2.5" stroke-linejoin="round"/></svg>';
  }
  /* ---------- 太空竞技场 · 做题大王争霸赛（2026-10-19，服务器见 server/contest.js；对战走 social.js 的 rule = 'contest'） ----------
   * 报名 → 满 5 人定抽签时间（全服公告）→ 抽签（全服动画，可回放）→ 瑞士轮（每轮 2~3 天，22:00 截止）→ 前两名决赛 → 发奖
   * 太空竞技场页面：报名名单、抽签时间、我的对局（对手在线时「对战」按钮亮起）、赛程和每局回放、积分榜、直播入口 */
  var CONTEST = { id: 'quiz1', name: '第一届做题大王争霸赛' }, CT = { data: null, busy: false, err: '', at: 0 };
  var CT_RW = [{ exp: 300000, t: 1 }, { exp: 200000, t: 1 }, { exp: 150000, t: 1 }, { exp: 120000, t: 1 }];   // 第 1~4 名；之后都按 CT_RW0（兑换券每人 1 张）
  var CT_RW0 = { exp: 80000, t: 1 };
  MATS.ctShare = { name: 'S1争霸赛精灵分享券', d: '第一届做题大王争霸赛所有参赛选手的纪念。在储存箱里使用，可以送一位好友一只 LV10 的尖盔虫和 200 个花剑圆弧。' };   // 2026-11-02
  // 分享券：选一位好友（好友列表从服务器取）
  function ctShareDlg() {
    if (!window.CLOUD || !CLOUD.user || !CLOUD.user()) { toast('要联网登录后才能分享'); return; }
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'cts-dlg';
    var draw = function (list, err) {
      d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" style="max-width:480px"><span class="step">S1争霸赛精灵分享券</span><h2>分享给哪位好友？</h2><p>Ta 会收到一封邮件：LV10 尖盔虫 + 200 个花剑圆弧。</p>' +
        (err ? '<p class="hint red">' + esc(err) + '</p>' : !list ? '<p class="hint">正在读取好友列表……</p>' : !list.length ? '<p class="hint">还没有好友。去「社交 → 玩家」里加好友吧。</p>' :
          '<div class="cts-list">' + list.map(function (p) { return '<button type="button" class="btn ghost cts-f" data-ctsto="' + esc(p.user) + '"><b>' + esc(p.name || p.user) + '</b>' + (p.online ? '<small>在线</small>' : '') + '</button>'; }).join('') + '</div>') +
        '<div class="soc-foot"><button type="button" class="btn ghost" data-ctsx="1">取消</button></div></div>';
    };
    draw(null); document.body.appendChild(d);
    CLOUD.api('GET', '/api/players').then(function (r) { draw(r && r.players ? r.players.filter(function (p) { return p.friend && !p.me; }) : null, r && r.players ? '' : '读取好友失败，请稍后再试'); }, function () { draw(null, '读取好友失败，请稍后再试'); });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-ctsx]')) { d.remove(); return; }
      var b = e.target.closest('[data-ctsto]'); if (!b) return;
      var to = b.dataset.ctsto, nm0 = b.querySelector('b').textContent;
      d.remove();
      txRun('ctShare', { to: to }, function (r) { ui.itMsg = '已分享给「' + (r && r.name || nm0) + '」！Ta 会收到一封邮件。'; if (!acc.items.ctShare) ui.itSel = null; renderItems(); toast(ui.itMsg); });
    });
  }
  MATS.ctTicket = { name: '神秘精灵兑换券', d: '第一届做题大王争霸赛的参赛奖励。在储存箱里使用，1 张兑换一只 LV10 的尖盔虫（战斗系），外加 200 个花剑圆弧。' };   // 2026-11-02 揭晓：尖盔虫   // 2026-10-24：改回待定（之后补充新精灵），不再兑换雷明灯
  function contestMe() { return !!(acc && acc.contest && acc.contest[CONTEST.id]) || !!(CT.data && CT.data.mine); }
  function ctName(u) { return (CT.data && CT.data.names && CT.data.names[u]) || u; }
  function bjText(t) { var d = new Date(t + 8 * 3600 * 1000); return (d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日 ' + ('0' + d.getUTCHours()).slice(-2) + ':' + ('0' + d.getUTCMinutes()).slice(-2); }
  function leftText(ms) { if (ms <= 0) return '马上'; var h = Math.floor(ms / 3600000), m = Math.ceil(ms % 3600000 / 60000); return h >= 24 ? Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时' : h ? h + ' 小时 ' + m + ' 分' : m + ' 分钟'; }
  function contestLoad(cb) {
    if (cb) (CT.cbs = CT.cbs || []).push(cb);
    if (CT.busy || typeof CLOUD === 'undefined' || !CLOUD.api) return; CT.busy = true;
    var done = function () { var L = CT.cbs || []; CT.cbs = []; L.forEach(function (f) { try { f(); } catch (e) {} }); };
    CLOUD.api('GET', '/api/contest').then(function (r) {
      CT.busy = false; CT.at = Date.now();
      if (r._code === 200) { CT.data = r; CT.err = ''; if (r.mine && acc) { if (!acc.contest) acc.contest = {}; if (!acc.contest[CONTEST.id]) { acc.contest[CONTEST.id] = Date.now(); save(); } } ctReward(); }
      else CT.err = r.error || '暂时连不上服务器';
      ctRedraw(); done();
    }).catch(function () { CT.busy = false; CT.err = '暂时连不上服务器'; ctRedraw(); CT.cbs = []; });
  }
  function ctRedraw() { var el = $('ct-box'); if (el) el.innerHTML = contestInner(); }
  function contestSign() {
    if (contestMe() || CT.busy) return;
    if (typeof CLOUD === 'undefined' || !CLOUD.api) { toast('需要登录账号才能报名。'); return; }
    CT.busy = true;
    CLOUD.api('POST', '/api/contest', {}).then(function (r) {
      CT.busy = false;
      if (r._code === 200) { CT.data = r; if (!acc.contest) acc.contest = {}; acc.contest[CONTEST.id] = Date.now(); save(); toast('报名成功！请等待抽签。'); }
      else toast(r.error || '报名失败，请稍后再试。');
      ctRedraw();
    }).catch(function () { CT.busy = false; toast('暂时连不上服务器，请稍后再试。'); });
  }
  // 冠军打完：按名次发奖（每个账号一次，邮箱里领）
  function ctReward() {   // 争霸赛结束：名次奖励邮件和称号由服务器发
    var D = CT.data; if (!D || D.status !== 'done' || !D.ranks || !acc) return;
    if (D.ranks.indexOf(D.me) < 0 || (acc.mailSeen && acc.mailSeen['contest-' + CONTEST.id + '-rw'])) return;
    deliverMail(true);
  }
  function ctStatusText(D) {
    if (!D) return CT.err ? '（' + CT.err + '）' : '正在读取……';
    if (D.status === 'signup') return D.drawAt ? '报名中 · 抽签 ' + bjText(D.drawAt) + ' 开始（还有 ' + leftText(D.drawAt - Date.now()) + '），开始即截止' : '报名中 · 满 ' + D.min + ' 人后确定抽签时间（现在 ' + D.count + ' 人）';
    if (D.status === 'swiss') { var R = D.rounds[D.rounds.length - 1]; return '瑞士轮第 ' + (R ? R.n : 1) + ' / ' + D.swissN + ' 轮进行中' + (R ? ' · ' + bjText(R.deadline) + ' 截止' : ''); }
    if (D.status === 'final') { var F = D.rounds[D.rounds.length - 1]; return '决赛进行中' + (F ? ' · ' + bjText(F.deadline) + ' 截止' : ''); }
    if (D.status === 'done') return '已结束 · 冠军 ' + ctName(D.ranks[0]);
    return '';
  }
  function ctPairRow(p) {
    var res = !p.w ? '<span class="hint">未完成</span>' : '<b class="blue">' + esc(ctName(p.w)) + ' 胜</b> <small>' + (p.how === 'play' ? (p.score ? p.score[0] + ' : ' + p.score[1] : '') : p.how === 'online' ? '对手未上线' : p.how === 'forfeit' ? '对手离开' : '随机判定') + '</small>';
    var reps = (p.replays || []).map(function (x) { return '<button type="button" class="btn ghost ct-rep" data-ctrep="' + esc(x.id) + '">▶ 第 ' + x.game + ' 局</button>'; }).join('');
    return '<li class="ct-pair' + (p.a === CT.data.me || p.b === CT.data.me ? ' me' : '') + '"><span class="ct-vs"><b' + (p.w === p.a ? ' class="win"' : '') + '>' + esc(ctName(p.a)) + '</b> vs <b' + (p.w === p.b ? ' class="win"' : '') + '>' + esc(ctName(p.b)) + '</b></span><span class="ct-res">' + res + '</span>' + (reps ? '<span class="ct-reps">' + reps + '</span>' : '') + '</li>';
  }
  function contestInner() {
    var D = CT.data, me = contestMe();
    var h = '<p class="ct-st">' + esc(ctStatusText(D)) + '</p>';
    if (!D) return h + '<div class="soc-foot">' + (me ? '<button type="button" class="btn" disabled>已报名</button>' : '<button type="button" class="btn primary" data-ctsign="1">报名参赛</button>') + '</div>';
    if (D.status === 'signup') {
      h += '<p class="hint">做题家们，比一比谁才是真正的做题大王！瑞士轮决出前两名，再打决赛。所有参赛者都能得到神秘精灵兑换券和大量经验，名次越高奖励越丰富。</p>' +
        '<div class="ct-names"><b>已报名 ' + D.count + ' 人</b>' + (D.players.length ? D.players.map(function (p) { return '<span class="chip' + (p.user === D.me ? ' me' : '') + '">' + esc(p.name) + '</span>'; }).join('') : '<span class="hint">还没有人报名</span>') + '</div>' +
        '<div class="soc-foot">' + (me ? '<button type="button" class="btn" disabled>已报名 · 等待抽签</button>' : '<button type="button" class="btn primary" data-ctsign="1">报名参赛</button>') + '</div>';
      return h;
    }
    h += '<div class="soc-foot ct-tools"><button type="button" class="btn ghost" data-ctdraw="1">▶ 回放抽签</button></div>';
    // 我的对局
    var M0 = D.myMatch;
    if (M0 && !M0.done) {
      var wsOk = window.HSSOCIAL && window.HSSOCIAL.wsOk && window.HSSOCIAL.wsOk(), can = M0.oppOnline && wsOk;
      h += '<div class="ct-my"><span class="tape l"></span><b>你的' + (M0.final ? '决赛' : '第 ' + M0.round + ' 轮') + '对手：' + esc(M0.oppName) + '</b> <span class="dot' + (M0.oppOnline ? ' on' : '') + '"></span><small>' + (M0.oppOnline ? '在线' : '不在线') + '</small>' +
        (M0.part ? '<p class="hint"><b>上次打到一半：比分 ' + ((M0.part[D.me] | 0) + ' : ' + (M0.part[M0.opp] | 0)) + '，再约会接着打。</b></p>' : '') +
        '<p class="hint">bo3（先赢 2 局），每局各带 6 只、禁对方 1 只，再调整出场顺序和技能，5v5。请在 ' + bjText(M0.deadline) + ' 之前和对手同时上线完成对战；到时还没打，在线时间更长的一方获胜。</p>' +
        '<div class="soc-foot"><button type="button" class="btn primary" data-ctfight="' + esc(M0.opp) + '"' + (can ? '' : ' disabled') + '>' + (can ? '⚔ 对战' : M0.oppOnline ? '正在连接服务器……' : '对手上线后才能对战') + '</button></div></div>';
    } else if (M0 && M0.done) h += '<p class="ct-my done">你这一轮的对局已经结束（' + (M0.w === D.me ? '胜' : '负') + '），等待其他对局。</p>';
    // 重赛（2026-10-26）：双方都在线、都同意、还在这一轮的期限内，可以把已经打完的结果作废重打
    var RM = D.rematch;
    if (RM) { var wsOk2 = window.HSSOCIAL && window.HSSOCIAL.wsOk && window.HSSOCIAL.wsOk(), can2 = RM.oppOnline && wsOk2;
      h += '<div class="ct-my"><b>' + (RM.final ? '决赛' : '第 ' + RM.round + ' 轮') + ' vs ' + esc(RM.oppName) + '（' + (RM.w === D.me ? '胜' : '负') + '）</b><p class="hint">如果这场打得有问题，双方都同意时可以申请重赛：结果作废，重新打一场 bo3。期限：' + bjText(RM.deadline) + '。</p>' +
        '<div class="soc-foot"><button type="button" class="btn" data-ctrematch="' + esc(RM.opp) + '"' + (can2 ? '' : ' disabled') + '>' + (can2 ? '申请重赛' : '对手在线时才能申请') + '</button></div></div>'; }
    // 直播
    if (D.live && D.live.length) h += '<div class="ct-live"><b>🔴 正在直播</b>' + D.live.map(function (L) { return '<button type="button" class="btn ghost" data-ctwatch="' + esc(L.host) + '">' + esc(ctName(L.a)) + ' vs ' + esc(ctName(L.b)) + ' · 观看</button>'; }).join('') + '</div>';
    // 冠军
    if (D.status === 'done' && D.ranks) h += '<div class="ct-podium">' + D.ranks.slice(0, 3).map(function (u, i) { return '<div class="ct-pl p' + (i + 1) + '"><span>' + ['🏆 冠军', '🥈 亚军', '🥉 第 3 名'][i] + '</span><b>' + esc(ctName(u)) + '</b></div>'; }).join('') + '</div>';
    // 赛程
    h += '<h4 class="ct-h">赛程</h4>' + D.rounds.slice().reverse().map(function (R) {
      return '<div class="ct-round"><p><b>' + (R.final ? '决赛' : '第 ' + R.n + ' 轮') + '</b> <small>' + (R.closed ? '已结束' : '截止 ' + bjText(R.deadline)) + '</small></p><ul>' + R.pairs.map(ctPairRow).join('') + (R.bye ? '<li class="ct-pair"><span class="ct-vs"><b>' + esc(ctName(R.bye)) + '</b> 轮空</span><span class="ct-res"><small>直接算胜</small></span></li>' : '') + '</ul></div>';
    }).join('');
    // 积分榜
    if (D.standings && D.standings.length) h += '<h4 class="ct-h">瑞士轮积分</h4><table class="ct-tb"><thead><tr><th>#</th><th>选手</th><th>胜</th><th>负</th><th>对手分</th><th>小分</th></tr></thead><tbody>' +
      D.standings.map(function (x, i) { return '<tr' + (x.user === D.me ? ' class="me"' : '') + '><td>' + (i + 1) + '</td><td>' + esc(ctName(x.user)) + '</td><td>' + x.w + '</td><td>' + x.l + '</td><td>' + x.buch + '</td><td>' + (x.gd > 0 ? '+' : '') + x.gd + '</td></tr>'; }).join('') + '</tbody></table><p class="hint">胜场相同时依次比对手分（遇到过的对手的胜场之和）、小分（赢的局数 − 输的局数）。</p>';
    return h;
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ctsign) { contestSign(); return; }
    if (b.dataset.ctdraw) { ctDrawShow(); return; }
    if (b.dataset.ctrematch) { if (window.HSSOCIAL && window.HSSOCIAL.ctRematch) window.HSSOCIAL.ctRematch(b.dataset.ctrematch); return; }
    if (b.dataset.ctfight) { if (window.HSSOCIAL && window.HSSOCIAL.ctAsk) { var M1 = CT.data && CT.data.myMatch; window.HSSOCIAL.ctAsk(b.dataset.ctfight, M1 ? M1.oppName : '', CONTEST.name + (M1 ? ' · ' + (M1.final ? '决赛' : '第 ' + M1.round + ' 轮') : '')); } return; }
    if (b.dataset.ctwatch) { if (window.HSSOCIAL && window.HSSOCIAL.watch) window.HSSOCIAL.watch(b.dataset.ctwatch); return; }
    if (b.dataset.ctrep) { if (window.HSSOCIAL && window.HSSOCIAL.replay) window.HSSOCIAL.replay(b.dataset.ctrep); return; }
  });
  function goContest() { go('arena', 'contest'); }
  function sarenaPage() {
    if (!CT.busy && (!CT.data || Date.now() - CT.at > 15000)) contestLoad();
    clearInterval(ex.ctTick);
    ex.ctTick = setInterval(function () { if (!document.getElementById('ct-box')) { clearInterval(ex.ctTick); return; } contestLoad(); }, 20000);
    return '' +   // 2026-11-02：竞技对战搬到飞船终端，这里只剩争霸赛
      '<article class="log-card ct-card"><span class="tape l"></span><span class="chip log-tag">精灵王争霸赛</span><h3>' + CONTEST.name + '</h3><div id="ct-box">' + contestInner() + '</div></article>';
  }
  function contestLogHTML() {
    var D = CT.data, ns = D && D.notices ? D.notices.slice(-3).reverse() : [];
    return '<article class="log-card ct-card"><span class="tape l"></span><span class="chip log-tag">精灵王争霸赛</span><h3>' + CONTEST.name + '</h3>' +
      '<p>' + esc(ctStatusText(D)) + '</p>' + (ns.length ? '<ul class="ct-news">' + ns.map(function (n) { return '<li><b>' + esc(n.title.replace(CONTEST.name + ' · ', '')) + '</b><small>' + bjText(n.t) + '</small><span>' + esc(n.text) + '</span></li>'; }).join('') + '</ul>' : '<p class="hint">飞船终端里的「争霸赛」开张了！' + (contestMe() ? '你已经报名了。' : '快去报名吧。') + '</p>') +
      '<div class="soc-foot"><button type="button" class="btn primary" data-gosarena="1">去争霸赛</button></div></article>';
  }
  // 抽签动画：报名的船员先按报名顺序摆开 → 翻面洗牌 → 按抽签结果排好 → 两两亮出第一轮对阵
  function ctDrawShow() {
    var D = CT.data; if (!D || !D.order || !D.order.length) { contestLoad(function () { if (CT.data && CT.data.order && CT.data.order.length) ctDrawShow(); }); return; }
    var old = document.querySelector('.ctd'); if (old) old.remove();
    var names = D.players.map(function (p) { return p.user; }).filter(function (u) { return D.order.indexOf(u) >= 0; }), R1 = D.rounds[0] || { pairs: [] };
    if (names.length !== D.order.length) names = D.order.slice().sort();
    var el = document.createElement('div'); el.className = 'ctd';
    el.innerHTML = '<div class="ctd-box"><h2>' + CONTEST.name + ' · 抽签</h2><p class="ctd-msg" id="ctd-msg">共 ' + names.length + ' 名选手</p><div class="ctd-stage" id="ctd-stage">' +
      names.map(function (u, i) { return '<div class="ctd-card" data-u="' + esc(u) + '"><span class="ctd-f">' + esc(ctName(u)) + '</span><span class="ctd-b">?</span></div>'; }).join('') +
      '</div><ul class="ctd-pairs" id="ctd-pairs"></ul><div class="soc-foot"><button type="button" class="btn primary" id="ctd-x">跳过</button></div></div>';
    document.body.appendChild(el);
    var cards = [].slice.call(el.querySelectorAll('.ctd-card')), N = cards.length, cols = Math.min(4, N), timers = [];
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    var rows = Math.ceil(N / cols); el.querySelector('#ctd-stage').style.height = Math.max(120, rows * 58 + 20) + 'px';
    function place(c, k) { c.style.left = (4 + (k % cols) * (92 / cols)) + '%'; c.style.top = (10 + Math.floor(k / cols) * 58) + 'px'; c.style.transform = 'none'; }
    function close() { timers.forEach(clearTimeout); if (el.parentNode) el.remove(); }
    cards.forEach(function (c, i) { place(c, i); });
    at(1200, function () { el.querySelector('#ctd-msg').textContent = '翻面、洗牌……'; cards.forEach(function (c, i) { c.classList.add('flip'); c.style.left = (40 + (i % 3) * 2) + '%'; c.style.top = (10 + (i % 2) * 6) + 'px'; c.style.transform = 'rotate(' + (i * 9 - 20) + 'deg)'; }); });
    for (var r = 0; r < 7; r++) at(1900 + r * 230, function () { cards.forEach(function (c) { c.style.left = (40 + (Math.random() - 0.5) * 50) + '%'; c.style.top = Math.round(10 + Math.random() * Math.max(0, rows * 58 - 50)) + 'px'; c.style.transform = 'rotate(' + Math.round((Math.random() - 0.5) * 50) + 'deg)'; c.style.zIndex = Math.floor(Math.random() * 20); }); });
    at(3700, function () { el.querySelector('#ctd-msg').textContent = '抽签结果！'; });
    D.order.forEach(function (u, k) { at(3800 + k * 180, function () { var c = cards.filter(function (x) { return x.dataset.u === u; })[0]; if (c) { place(c, k); c.style.zIndex = 30 + k; c.classList.remove('flip'); } }); });
    var t1 = 3900 + N * 180;
    R1.pairs.forEach(function (p, k) { at(t1 + 400 + k * 700, function () { var li = document.createElement('li'); li.innerHTML = '<b>' + esc(ctName(p.a)) + '</b> vs <b>' + esc(ctName(p.b)) + '</b>'; el.querySelector('#ctd-pairs').appendChild(li); }); });
    at(t1 + 400 + R1.pairs.length * 700, function () {
      if (R1.bye) { var li = document.createElement('li'); li.innerHTML = '<b>' + esc(ctName(R1.bye)) + '</b> 第一轮轮空'; el.querySelector('#ctd-pairs').appendChild(li); }
      el.querySelector('#ctd-msg').textContent = '第一轮对阵已经确定，去飞船终端的「争霸赛」看看吧！'; el.querySelector('#ctd-x').textContent = '关闭';
    });
    el.addEventListener('click', function (e) { if (e.target.id === 'ctd-x') close(); });
  }
  // 全服公告弹窗（争霸赛的满员、抽签、每轮结果、冠军）
  var ctNoticeQ = [];
  function ctNoticePop(n) {
    if (!n || !acc) return;
    if (!acc.ctSeen) acc.ctSeen = {};
    if (acc.ctSeen[n.id]) return;
    if (!ready() || ex.fighting || ex.view === 'vn' || document.querySelector('.soc-dlg') || document.querySelector('.ctd') || ($('battle') && !$('battle').hidden)) { if (ctNoticeQ.indexOf(n) < 0) ctNoticeQ.push(n); return; }
    acc.ctSeen[n.id] = 1; save();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'ct-dlg';
    d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span><span class="step">全服公告 · 精灵王争霸赛</span><h2>' + esc(n.title) + '</h2><p>' + esc(n.text) + '</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-ctx="1">知道了</button><button type="button" class="btn primary" data-ctgo2="1">去争霸赛</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-ctx]')) { d.remove(); return; }
      if (e.target.closest('[data-ctgo2]')) { d.remove(); goContest(); }
    });
  }
  window.HSCT = {
    reload: function () { contestLoad(); },
    notice: function (n) { if (CT.data) { CT.data.notices = (CT.data.notices || []).concat([n]); } contestLoad(); ctNoticePop(n); },
    draw: function () { contestLoad(function () { if (!ex.fighting && !($('battle') && !$('battle').hidden)) ctDrawShow(); }); },
    ready: function (m) {
      if (ex.fighting || ($('battle') && !$('battle').hidden) || document.querySelector('.soc-dlg')) return;
      var d = document.createElement('div'); d.className = 'soc-dlg';
      d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span><span class="step">' + CONTEST.name + ' · ' + (m.final ? '决赛' : '第 ' + m.round + ' 轮') + '</span><h2>你的对手 ' + esc(m.oppName) + ' 在线！</h2><p class="hint">现在就可以开打：bo3，各带 6 只、禁对方 1 只。</p>' +
        '<div class="soc-foot"><button type="button" class="btn ghost" data-ctx="1">稍后</button><button type="button" class="btn primary" data-ctfight2="1">⚔ 发起对战</button></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        if (e.target === d || e.target.closest('[data-ctx]')) { d.remove(); return; }
        if (e.target.closest('[data-ctfight2]')) { d.remove(); if (window.HSSOCIAL && window.HSSOCIAL.ctAsk) window.HSSOCIAL.ctAsk(m.opp, m.oppName, CONTEST.name + ' · ' + (m.final ? '决赛' : '第 ' + m.round + ' 轮')); }
      });
    },
    refresh: function () { contestLoad(); }
  };
  function stationSvg() { return '<img class="station-ic" src="images/planets/station.webp" alt="">'; }   // 2026-10-27：空间站立绘（照片抠图 + 手绘风格）

  // 马亚尔星系：星系图，点星球进入
  function mayarMap() {
    var pts = Object.keys(MAYAR).map(function (id) {
      var p = planetOf(id), m = MAYAR[id], open = planetOpen(p), lock = open ? '' : p.soon ? '敬请期待' : '读完「' + SITES[p.after].chapter.split(' · ')[1] + '」后解锁';
      return '<button type="button" class="mp' + (open ? '' : ' locked') + '" data-planet="' + id + '"' + (open ? '' : ' disabled') + ' style="--mp-x:' + m[0] + '%;--mp-y:' + m[1] + '%;width:' + m[2] + '%" title="' + esc(p.name + '：' + (open ? p.d : lock)) + '">' +
        '<span class="mp-ic">' + planetSvg(id) + '</span><span class="mp-lb"><b>' + p.name + '</b><small>' + (open ? p.ptype : p.soon ? p.ptype + ' · 敬请期待' : '未解锁') + '</small></span></button>';
    }).join('') + MAYAR_UNK.map(function (m) { return '<span class="mp unk" style="--mp-x:' + m[0] + '%;--mp-y:' + m[1] + '%" title="未知星球：更多星球敬请期待">?</span>'; }).join('');
    return '<div class="mayar-map"><img class="mayar-bg" src="' + BG.mayar + '" alt=""><div class="mayar-planets">' + pts + '</div>' + starMapTools() + '</div>';
  }
  var STAR_MAPS = [['earth', '地球'], ['mayar', '马亚尔星系']];
  var EARTH_PLACES = {
    wuchang: { name: '武昌', lon: 114.31, lat: 30.55, stories: ['school', 'river'], scenes: [
      ['gate', '省实验中学'], ['flag', '校园升旗台'], ['qiyi', '起义门'], ['street', '彭刘杨路'], ['bridge', '武汉长江大桥']
    ], miniMap: { image: 'wuchang_city_map', pins: [
      { scene: 'gate', x: 51.19, y: 29.55 }, { scene: 'flag', x: 56, y: 23, side: 'top' },
      { scene: 'qiyi', x: 59.44, y: 86.18 }, { scene: 'street', x: 52.37, y: 51.43 },
      { scene: 'bridge', x: 43.12, y: 37.05, left: true }
    ] } },
    jiuquan: { name: '酒泉', lon: 100.29, lat: 40.96, labelLeft: true, stories: ['jiuquan'], scenes: [
      ['jslc', '酒泉卫星发射中心'], ['tower', '发射塔']
    ], miniMap: { image: 'jiuquan_city_map', alt: '酒泉卫星发射中心及周边区域示意图', pins: [
      { scene: 'jslc', x: 53, y: 48, left: true }, { scene: 'tower', x: 64, y: 30 }
    ] } },
    rome: { name: '罗马', lon: 12.5, lat: 41.9, music: 'cityOfRome', scenes: [
      ['rome_colosseum', '斗兽场'], ['rome_forum', '古罗马遗址'], ['rome_court', '审判庭', 'sanctify'], ['rome_vittorio_bridge', '维托里奥·埃马努埃莱二世桥']
    ], miniMap: { image: 'rome_city_map', backdrop: 'rome_city_overlook', pins: [
      { scene: 'rome_court', x: 24.42, y: 39.01, label: '梵蒂冈 · 审判庭', side: 'top' },
      { scene: 'rome_vittorio_bridge', x: 36.82, y: 41.67 },
      { scene: 'rome_forum', x: 61.63, y: 64.48, left: true }, { scene: 'rome_colosseum', x: 69.86, y: 70.53 }
    ] } },
    tenerife: { name: '特内里费', lon: -16.65, lat: 28.03, entry: 1, scenes: [
      ['tenerife_district', '海岛街区'], ['tenerife_island', '绝地海岛']
    ], miniMap: { image: 'tenerife_city_map', backdrop: 'tenerife_palms', alt: '特内里费南岸小地图', pins: [
      { scene: 'tenerife_district', x: 24.64, y: 60.97 }, { scene: 'tenerife_island', x: 70.26, y: 44.77, left: true }
    ] } },
    edinburgh: { name: '爱丁堡', lon: -3.19, lat: 55.95, labelLeft: true, music: 'scotlandTheBrave', scenes: [
      ['edinburgh_princes_street', '王子街'], ['edinburgh_waverley', 'Waverley车站'], ['edinburgh_docks', '漕运码头'], ['edinburgh_coastal_town', '海滨小镇'],
      ['edinburgh_the_mont', '牛尉之家', ['glory1', 'glory2', 'glory3']], ['edinburgh_meadows', '咩Dows'], ['edinburgh_hotpot', '香巴辣火锅'],
      [WARDROBE.PHOTO_SCENE, 'BS']
    ], miniMap: { image: 'edinburgh_city_map', backdrop: 'edinburgh_palace_backdrop', pins: [
      { scene: 'edinburgh_princes_street', x: 48.79, y: 67.59, left: true }, { scene: 'edinburgh_waverley', x: 51.52, y: 67.81 },
      { scene: 'edinburgh_docks', x: 56.78, y: 17.47, label: 'Leith 港口', left: true }, { scene: 'edinburgh_coastal_town', x: 61.18, y: 29.35 },
      { scene: 'edinburgh_the_mont', x: 50.84, y: 89.3 }, { scene: 'edinburgh_meadows', x: 49.72, y: 85.14, left: true },
      { scene: 'edinburgh_hotpot', x: 35.48, y: 80.63, side: 'offset-left' },
      { scene: WARDROBE.PHOTO_SCENE, x: 51.4, y: 80.85, label: 'BS · 商学院' }
    ] } }
  };
  function starMapTools() { return '<nav class="mayar-tools" aria-label="剧情回顾入口">' + arcMapEntryHTML() + '</nav>'; }
  function starMapTabs() {
    return '<nav class="star-map-tabs" aria-label="探索目的地">' + STAR_MAPS.map(function (map) {
      var selected = map[0] === ex.starMap;
      return '<button type="button" data-star-map="' + map[0] + '" aria-pressed="' + selected + '" aria-controls="star-map-content">' + map[1] + '</button>';
    }).join('') + '</nav>';
  }
  function starMapFrame(content) {
    return '<div class="star-map-page"><section class="mayar">' + starMapTabs() + '<div class="star-map-content" id="star-map-content">' + content + '</div></section></div>';
  }
  function starMapHTML() { return starMapFrame(ex.starMap === 'earth' ? earthMap() : mayarMap()); }
  function earthMap() {
    // 底图采用等距圆柱投影，中央经线 25°E。坐标对应城市或发射中心的位置。
    var pins = Object.keys(EARTH_PLACES).map(function (id) {
      var place = EARTH_PLACES[id], x = (place.lon - 25 + 180) * 100 / 360, y = (90 - place.lat) * 100 / 180;
      return '<button type="button" class="earth-pin' + (place.labelLeft ? ' label-left' : '') + '" data-earth-place="' + id + '" style="--pin-x:' + x.toFixed(2) + '%;--pin-y:' + y.toFixed(2) + '%"><i aria-hidden="true"></i><b>' + place.name + '</b></button>';
    }).join('');
    return '<div class="mayar-map earth-map"><div class="earth-atlas-fit"><div class="earth-atlas"><img src="' + BG.earth_world + '" alt="世界地图">' + pins + '</div></div>' + starMapTools() + '</div>';
  }
  function earthCityMapHTML(place) {
    var map = place.miniMap, current = place.scenes[ex.earthScene][0];
    var pins = map.pins.map(function (pin) {
      var scene = place.scenes.find(function (s) { return s[0] === pin.scene; });
      var label = pin.label || scene[1];
      return '<button type="button" class="earth-city-pin' + (pin.side ? ' label-' + pin.side : pin.left ? ' label-left' : '') + '" data-earth-jump="' + pin.scene + '" title="' + esc(scene[1]) + '" aria-label="传送到' + esc(label) + '"' + (pin.scene === current ? ' aria-current="location"' : '') + ' style="--pin-x:' + pin.x + '%;--pin-y:' + pin.y + '%"><i aria-hidden="true"></i><b>' + esc(label) + '</b></button>';
    }).join('');
    var backdrop = map.backdrop ? '<img class="earth-city-overlook" src="' + BG[map.backdrop] + '" alt="">' : '';
    return starMapFrame('<section class="earth-place earth-city-map" data-earth-city="' + ex.earthPlace + '" aria-label="' + place.name + '小地图">' + backdrop +
      '<header class="earth-city-head"><h2>' + place.name + ' · 小地图</h2><button type="button" class="btn ghost" data-earth-mini-close>返回场景</button></header>' +
      '<div class="earth-city-fit"><div class="earth-city-atlas"><img class="earth-city-plan" src="' + BG[map.image] + '" alt="' + esc(map.alt || place.name + '街道平面图') + '">' + pins + '</div></div>' +
      '<footer class="earth-city-foot"><small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a> · OpenFreeMap · © OpenMapTiles</small></footer></section>');
  }
  function earthPlaceHTML() {
    var place = EARTH_PLACES[ex.earthPlace], scene = place.scenes[ex.earthScene];
    if (ex.earthMiniMap) return earthCityMapHTML(place);
    var src = BG[scene[0]], pending = (place.stories || []).find(function (id) { return unlocked(id) && !prog(id).done; });
    var teacher = scene[0] === 'gate' ? '<button type="button" class="npc-stand earth-teacher" data-earth-teacher aria-haspopup="dialog" aria-label="和张卫国对话"><img src="' + CHARS.zwg + '" alt=""><span>张卫国</span></button>' : '';
    var mini = '<nav class="planet-map-tools earth-map-tools" aria-label="场景导航"><button type="button" data-earth-mini-open><span aria-hidden="true">🗺</span><b>小地图</b></button></nav>';
    var hotpot = scene[0] === 'edinburgh_hotpot' ? '<button type="button" class="scene-go hotpot-scene-action" data-hotpot-open>🍲 煮火锅</button>' :
      scene[0] === 'edinburgh_princes_street' ? '<button type="button" class="scene-go hotpot-scene-action" data-hotpot-exchange>£ 兑换英镑</button>' : '';
    var shirt = WARDROBE.LAOFUZI_SHIRT;
    var market = scene[0] === shirt.scene ? '<button type="button" class="scene-go tenerife-market" ' + shopTileAction('wardrobe', shirt.id) +
      ' aria-haspopup="dialog"><span aria-hidden="true">🛒</span><b>Supermercado</b></button>' : '';
    var clothing = scene[0] === WARDROBE.MONT_SCENE && !WARDROBE.montComplete(acc) ?
      '<button type="button" class="earth-outfit-pick" data-mont-outfit aria-haspopup="dialog" aria-label="捡起牛尉的衣服" title="捡起牛尉的衣服">' +
      WARDROBE.MONT.map(function (item) {
        return '<img class="pile-' + item.slot + '" src="images/wardrobe/icon-' + item.icon + '.webp" alt="" draggable="false">';
      }).join('') + '</button>' : '';
    var photo = scene[0] === WARDROBE.PHOTO_SCENE ? '<button type="button" class="scene-go graduation-entry" data-graduation-open aria-haspopup="dialog">📷 拍照</button>' : '';
    return starMapFrame('<div class="earth-place" data-earth-scene="' + scene[0] + '"><img class="earth-place-art" src="' + src + '" alt="' + scene[1] + '">' + teacher + hotpot + clothing + market + photo +
      '<header class="planet-map-heading"><button type="button" class="btn ghost" data-earth-back="1" aria-label="返回地球地图">‹</button><div><small>地球 · ' + place.name + '</small><h2>' + scene[1] + '</h2></div>' + mini + '</header>' +
      (pending ? '<button type="button" class="planet-story-pin" data-go="' + pending + '" data-from="cont">继续「' + qName(pending) + '」</button>' : '') + '</div>');
  }
  function openEarthPlace(id, sceneIndex, after) {
    var place = EARTH_PLACES[id];
    if (!place) return;
    if (sceneIndex == null) sceneIndex = place.entry || 0;
    var scene = place.scenes[sceneIndex];
    if (!scene) return;
    var srcs = place.scenes.map(function (s) { return BG[s[0]]; }).concat(BG[place.miniMap.image], BG[place.miniMap.backdrop]);
    var fromMap = ex.view === 'earthPlace' && ex.earthMiniMap;
    if (place.scenes.some(function (s) { return s[0] === 'gate'; })) srcs = srcs.concat(CHARS.zwg, htmlImages(H.itemIcon('ins_reunion')));
    if (place.scenes.some(function (s) { return s[0] === WARDROBE.MONT_SCENE; })) {
      srcs = srcs.concat(WARDROBE.MONT.map(function (item) { return 'images/wardrobe/icon-' + item.icon + '.webp'; }));
    }
    if (place.scenes.some(function (s) { return s[0] === WARDROBE.LAOFUZI_SHIRT.scene; })) {
      srcs.push('images/wardrobe/icon-' + WARDROBE.LAOFUZI_SHIRT.icon + '.webp');
    }
    loadDestination('正在前往' + (fromMap ? scene[1] : place.name) + '～', srcs, function () {
      ex.planet = 'earth'; ex.starMap = 'earth'; ex.view = 'earthPlace';
      ex.earthPlace = id; ex.earthScene = sceneIndex; ex.earthMiniMap = false;
      if (page === 'explore') renderExplore(); else go('explore');
      if (fromMap) $('pg-explore').querySelector('[data-earth-mini-open]').focus({ preventScroll: true });
      if (after) after();
    });
  }
  function setEarthMiniMap(open) {
    ex.earthMiniMap = open;
    renderExplore();
    $('pg-explore').querySelector(open ? '[data-earth-mini-close]' : '[data-earth-mini-open]').focus({ preventScroll: true });
  }
  function openEarthStoryPlace(site) {
    openEarthPlace(site === 'jiuquan' ? 'jiuquan' : 'wuchang', site === 'river' ? 2 : 0);
  }
  function pickMontOutfit(button) {
    var scene = button.closest('[data-earth-scene]');
    if (!scene || scene.dataset.earthScene !== WARDROBE.MONT_SCENE || ex.earthMiniMap || ex.montPickupBusy) return;
    ex.montPickupBusy = button.disabled = true;
    txRun('wardrobe', { a:'pickSet', scene:WARDROBE.MONT_SCENE }, function (result) {
      ex.montPickupBusy = false;
      var pickup = $('pg-explore').querySelector('[data-mont-outfit]');
      if (pickup) pickup.remove();
      if (result.again) return;
      if (scene.isConnected) npcDlg({ name:'牛尉的衣服', sub:'牛尉之家', img:'images/wardrobe/icon-mont-top.webp', face:'mon',
        trigger:scene.querySelector('[data-earth-mini-open]'),
        lines:['牛尉不知跑哪儿去了，地上还落着一摞衣服。先替他收好吧。', '上衣、裤子和鞋子都收进了「玩家装扮」。'],
        btns:[['收好'], ['查看装扮', function () { ui.itTab = 'wardrobe'; ui.itSel = null; ui.itMsg = ''; go('items'); }]] });
      else toast('捡到了牛尉的整套衣服。');
    }, function (err) { ex.montPickupBusy = button.disabled = false; if (err) toast(err); });
  }
  var TEACHER_LINES = [
    '<strong>努力到无能为力，拼搏到感动自己！</strong>',
    '全卷考查的内容对高中物理覆盖面广，考查是高中物理的主干知识和核心能力。阅读量很大，思维量也很大，特别是非选择题的部分每个题的运算量都很大，这对学生在75分钟内完成要求很高。',
    '一切尽在物理中。李比鱼，计算题的15题是对牛顿运动定律中的相对运动的考查，16题是对带电粒子在电场中的抛物线运动以及在磁场中的圆周运动的考查，这都是高中的核心知识，与教学很贴切。'
  ];
  function earthTeacherTalk(trigger) {
    function showVisit(result) {
      var roll = result.gift ? 0 : Math.random();
      var greeting = result.gift ? esc(acc.name) + '，终于想到来看我了？这些拿去吃吧。' : TEACHER_LINES[roll < 0.7 ? 0 : roll < 0.85 ? 1 : 2];
      var lines = [greeting];
      if (result.daily) lines.push('每日拜访奖励 · 能量 ×' + fmt(result.daily));
      if (result.gift) {
        lines.push('<span class="teacher-gift">' + H.itemIcon('ins_reunion') + '<span>' + esc(rwList(result.gift).join('、')) + '<br>「好久不见」刻印 · 物攻 +20，特攻 +20</span></span>');
      }
      if (trigger.isConnected) npcDlg({ name: '张卫国', sub: '省实验中学', img: CHARS.zwg, trigger: trigger, lines: lines, btns: [['张老师好！']] });
      else if (result.daily || result.gift) toast('收到张卫国的礼物：' + (result.daily ? '能量 ×1,000' : '') + (result.daily && result.gift ? '、' : '') + (result.gift ? rwList(result.gift).join('、') : ''));
    }
    var available = CHRISTMAS.teacherRewards(acc, Date.now());
    if (!prog('school').done || (!available.daily && !available.gift)) { showVisit({}); return; }
    trigger.disabled = true;
    txRun('teacherVisit', {}, function (result) {
      trigger.disabled = false;
      renderRes();
      showVisit(result);
    }, function (err) {
      trigger.disabled = false;
      toast(err || '没能领取，请稍后再试。');
    });
  }
  var destinationLoad = null;
  function cancelDestinationLoad() { if (destinationLoad) destinationLoad.close(); }
  function loadDestination(message, srcs, enter, opt) {
    cancelDestinationLoad();
    opt = opt || {};
    var from = page, owner = acc && acc.name, host = $('pg-' + page), inert = host && host.inert;
    var L = LOADER.show(message, { delay: opt.delay == null ? 120 : opt.delay }), error, oldFocus = document.activeElement;
    if (host) { host.inert = true; host.setAttribute('aria-busy', 'true'); }
    var visit = destinationLoad = { close: function () {
      if (destinationLoad !== visit) return;
      destinationLoad = null; L.close();
      if (host) { host.inert = inert; host.removeAttribute('aria-busy'); }
      if (error) error.remove();
    } };
    function current() { return destinationLoad === visit && page === from && acc && acc.name === owner && !ex.fighting; }
    LOADER.decodeImages(srcs, function (n, total) { L.set(n / total); }).then(function () {
      if (!current()) { visit.close(); return; }
      L.done(function () { var active = current(); visit.close(); if (active) enter(); });
    }, function () {
      if (!current()) { visit.close(); return; }
      L.close();
      error = document.createElement('div'); error.className = 'soc-dlg';
      error.innerHTML = '<section class="soc-box xmas-load-error" role="alertdialog" aria-modal="true" aria-labelledby="destination-load-title"><h3 id="destination-load-title">' + (opt.failed || '场景贴图还没加载好') + '</h3><p>可以重新加载，或返回当前页面。</p><div class="soc-foot"><button type="button" class="btn" data-destination-back>返回</button><button type="button" class="btn primary" data-destination-retry>重新加载</button></div></section>';
      document.body.appendChild(error);
      error.addEventListener('click', function (e) {
        if (e.target.closest('[data-destination-retry]')) loadDestination(message, srcs, enter, opt);
        else if (e.target.closest('[data-destination-back]')) back();
      });
      error.addEventListener('keydown', function (e) { if (e.key === 'Escape') back(); });
      function back() { visit.close(); if (oldFocus && oldFocus.isConnected) oldFocus.focus({ preventScroll: true }); }
      error.querySelector('[data-destination-retry]').focus();
    });
  }
  function enterArena(mode, step, after) {
    if (!deptOpen('孝感') || ex.fighting || battlePending() || !$('battle').hidden) return;
    function enter() {
      if (window.HSARENA) HSARENA.home();
      if (ex.mode === 'replay') { stopTimers(); ex.mode = null; }
      ex.planet = 'jingchu'; ex.view = 'area'; ex.area = '孝感';
      if (page !== 'arena') switchPage('arena');
      if (mode && window.HSARENA) HSARENA.open(mode);
      else if (step) {
        var arrow = $('pg-arena').querySelector('[data-ship-step="' + step + '"]');
        if (arrow && !arrow.disabled) arrow.focus({ preventScroll:true });
      }
      if (after) after();
    }
    if (page === 'arena') enter();
    else loadDestination('正在前往孝感大厅～', [window.HSARENA ? HSARENA.cover() : BG.xiaogan], enter,
      { delay:0, failed:'孝感大厅的图片还没加载好' });
  }
  function arenaStories() {
    return deptSites('孝感').map(function (id) {
      var s = SITES[id], p = prog(id);
      return { id:id, name:s.chapter.split(' · ')[1], open:unlocked(id), done:!!p.done, started:p.at > 0 && !p.done,
        hint:!prog(s.after).done ? '读完「' + SITES[s.after].chapter.split(' · ')[1] + '」后开放' : s.needText };
    });
  }
  function playArenaStory(id) {
    if (page !== 'arena' || !SITES[id] || SITES[id].dept !== '孝感' || !unlocked(id)) return;
    loadDestination('正在载入剧情～', vnAssets(id), function () {
      ex.arc = false; page = 'explore';
      startVN0(id, 'replay', $('pg-explore'), !prog(id).at || prog(id).done);
      savePage(); renderTop(); HSVIEW.to(0, 0);
    });
  }
  function teleport(n, step) {
    if (SHIP_ROUTE.indexOf(n) < 0 || !deptOpen(n) || ex.fighting) return;
    if (n === '孝感') { enterArena(null, step, step ? null : function () { mysteryRoll('荆楚号 · 孝感大厅'); }); return; }
    var title = DEPTS[n][0];
    loadDestination('正在前往' + title + '～', [BG[AREA_BG[n]]], function () {
      ex.planet = 'jingchu'; ex.view = 'area'; ex.area = n; ex.tp = !step;
      if (page === 'arena') switchPage('explore'); else renderExplore();
      HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
      if (step) {
        var arrow = $('pg-explore').querySelector('[data-ship-step="' + step + '"]');
        if (arrow && !arrow.disabled) arrow.focus({ preventScroll: true });
      } else mysteryRoll('荆楚号 · ' + title);
    });
  }
  function planetSvg(id) {
    var P = planetOf(id); if (P && P.ivy) return ivySvg(); if (P && P.img) return planetImg(P, 120); if (P && P.color) return planetSvgC(P, 120);
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="36" fill="#cfe0f2" stroke="#23222b" stroke-width="3"/>' +
      '<path d="M36 44c8-6 16-4 20 2s12 4 14 10-6 12-14 12-6 10-14 10-14-8-12-16 0-14 6-18z M74 30c6 2 10 8 8 12s-8 2-10-2 0-10 2-10z M78 66c8-2 14 4 12 10s-10 8-14 4-4-12 2-14z" fill="#9cc79a" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/>' +
      '<ellipse cx="60" cy="60" rx="54" ry="14" fill="none" stroke="#c42f3a" stroke-width="2.5" stroke-dasharray="6 5" transform="rotate(-16 60 60)"/></svg>';
  }
  /* ---------- 芙罗拉星：挑战（关卡副本，未开放）+ 捕捉（随机野生精灵） ---------- */
  var WILD = WILD_POOLS, REGIONS = regionsOf('flora');   // 野外精灵表见 js/data/wild.js
  // 其他星球的示意图（立绘待补）：按星球主色画一个带纹路的圆
  function planetImg(P, w) { return '<img class="planet-img" src="' + P.img + '" alt="' + esc(P.name) + '" width="' + w + '" height="' + w + '">'; }   // 有星球立绘（P.img）的用图，没有的画示意图
  function planetSvgC(P, w) {
    var c = P.color, id = 'pc-' + P.id + w;
    var deco = { kamble: '<path d="M20 52c10-6 20 6 30 0s20-6 30 0 20 6 30 0M20 70c10-6 20 6 30 0s20-6 30 0 20 6 30 0" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/>',
      pompeii: '<path d="M30 80l14-26 10 14 12-30 14 30 10-12 10 24z" fill="' + c[1] + '"/><path d="M58 40l4-14 4 14" stroke="#ffd36b" stroke-width="3" fill="none"/>',
      laiting: '<path d="M58 46l-8 18h11l-6 22 18-26H62l6-14z" fill="#fff6b0" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/>',
      white: '<path d="M60 30v60M34 45l52 30M34 75l52-30" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="60" r="6" fill="#fff"/>',
      kongyan: '<path d="M18 96V74h14v-8h16v12h12V62h18v14h12v-6h16v26z" fill="' + c[1] + '" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/><path d="M34 44c4-6 12-6 16 0 4-4 12-2 12 4H30c0-2 2-4 4-4zM70 34c3-4 9-4 12 0 3-3 9-1 9 3H67c0-2 1-3 3-3z" fill="#fff" opacity=".9"/><path d="M56 56l8-4 8 4M62 52l2 6" stroke="#23222b" stroke-width="2" fill="none" stroke-linecap="round"/>' }[P.id] || '';
    if (P.belt) return '<svg viewBox="0 0 120 120" width="' + w + '" aria-hidden="true">' + [[30, 46, 13], [66, 36, 9], [86, 62, 15], [48, 80, 11], [20, 74, 7], [96, 30, 6]].map(function (r) { return '<ellipse cx="' + r[0] + '" cy="' + r[1] + '" rx="' + r[2] + '" ry="' + (r[2] * 0.8) + '" fill="#8b8576" stroke="#23222b" stroke-width="2.5"/>'; }).join('') +
      '<path d="M30 46L48 80M66 36L86 62M48 80L86 62" stroke="#d9b92a" stroke-width="2.5" stroke-dasharray="4 3"/>' + deco + '</svg>';
    return '<svg viewBox="0 0 120 120" width="' + w + '" aria-hidden="true"><defs><clipPath id="' + id + '"><circle cx="60" cy="60" r="36"/></clipPath></defs><g clip-path="url(#' + id + ')"><rect width="120" height="120" fill="' + c[0] + '"/>' + deco + '</g>' +
      '<circle cx="60" cy="60" r="36" fill="none" stroke="#23222b" stroke-width="3"/><ellipse cx="60" cy="60" rx="54" ry="13" fill="none" stroke="' + c[1] + '" stroke-width="2.5" stroke-dasharray="6 5" transform="rotate(-12 60 60)"/></svg>';
  }
  // 常春藤前哨站：缠着常春藤的六边形据点
  function ivySvg() {
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M60 22l33 19v38l-33 19-33-19V41z" fill="#3a4a3e" stroke="#23222b" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M60 36l21 12v24l-21 12-21-12V48z" fill="#26302a" stroke="#7fb27a" stroke-width="2"/><circle cx="60" cy="60" r="7" fill="#b98cff" stroke="#23222b" stroke-width="2"/>' +
      '<path d="M27 50c10 2 14 10 22 10s10-10 18-8 12 12 26 10" stroke="#5d9a55" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      [[34, 52], [50, 60], [66, 52], [84, 60]].map(function (q) { return '<path d="M' + q[0] + ' ' + q[1] + 'c-6-6-2-12 4-10 6-2 8 6 2 10z" fill="#7fb27a" stroke="#23222b" stroke-width="1.5"/>'; }).join('') +
      '<path d="M60 22v-10M56 12h8" stroke="#23222b" stroke-width="3" stroke-linecap="round"/><path d="M93 41l12-6M27 41l-12-6" stroke="#7d8a80" stroke-width="3"/></svg>';
  }
  function floraSvg(w) {
    return '<svg viewBox="0 0 120 120" width="' + w + '" aria-hidden="true"><defs><clipPath id="fl-c' + w + '"><circle cx="60" cy="60" r="36"/></clipPath></defs>' +
      '<g clip-path="url(#fl-c' + w + ')"><rect width="120" height="120" fill="#9fd08a"/>' +
      '<path d="M20 20h60c-6 10-2 18 6 22-14 4-22 12-24 22-12-6-26-4-42 2z" fill="#3f7d4a"/>' +
      '<path d="M66 70c10-6 22-6 36 0v40H58c4-12 4-28 8-40z" fill="#ece8dc"/><path d="M72 84l8 4 6-6M84 98l10-4" stroke="#bdb7a6" stroke-width="2" fill="none"/>' +
      '<circle cx="36" cy="38" r="3" fill="#2c5e36"/><circle cx="46" cy="30" r="3.5" fill="#2c5e36"/><circle cx="30" cy="50" r="2.5" fill="#2c5e36"/>' +
      '<path d="M40 80c4-2 6 0 8 2M50 88c3-2 5-1 7 1M34 92c3-2 5-1 7 1" stroke="#5c9a4e" stroke-width="2" fill="none" stroke-linecap="round"/></g>' +
      '<circle cx="60" cy="60" r="36" fill="none" stroke="#23222b" stroke-width="3"/>' +
      '<ellipse cx="60" cy="60" rx="54" ry="13" fill="none" stroke="#3f7d4a" stroke-width="2.5" stroke-dasharray="6 5" transform="rotate(14 60 60)"/></svg>';
  }
  function regionArt(id) {
    var bgc = { forest: '#cfe5c4', grass: '#e4f1cf', salt: '#efece4', kb_sea: '#cfe8f6', pp_lava: '#f4d1b8', pp_city: '#f2c2a8', lt_belt: '#2e3142', wh_snow: '#eef6fb' }[id], g = '';
    if (id === 'kb_sea') g = '<path d="M0 60h160v40H0z" fill="#6fb3dd"/>' + [64, 74, 84, 94].map(function (y, k) { return '<path d="M0 ' + y + 'c20-6 20 6 40 0s20-6 40 0 20 6 40 0 20-6 40 0" stroke="#fff" stroke-width="2" fill="none" opacity="' + (0.9 - k * 0.15) + '"/>'; }).join('') + '<ellipse cx="112" cy="58" rx="26" ry="5" fill="#f4e3b2" stroke="#23222b" stroke-width="2"/><path d="M108 56c0-12 4-18 4-22M108 40c-6-4-12-2-14 2M110 38c4-6 12-6 14-2" stroke="#4f9159" stroke-width="2.5" fill="none" stroke-linecap="round"/>';
    else if (id === 'pp_lava') g = '<path d="M0 70h160v30H0z" fill="#3a2f2b"/><path d="M40 70l30-44 12 12 10-8 28 40z" fill="#5a4038" stroke="#23222b" stroke-width="2"/><path d="M76 30c-4-8 0-14 6-18" stroke="#9a9a9a" stroke-width="5" fill="none" opacity=".6" stroke-linecap="round"/><path d="M10 84c20-4 30 6 50 2s30-8 50 0 30 4 40 0" stroke="#f26b2a" stroke-width="4" fill="none"/>';
    else if (id === 'lt_belt') g = [[24, 40, 12], [60, 66, 18], [104, 34, 10], [132, 70, 14], [86, 86, 8]].map(function (r) { return '<ellipse cx="' + r[0] + '" cy="' + r[1] + '" rx="' + r[2] + '" ry="' + (r[2] * 0.75) + '" fill="#8b8576" stroke="#111" stroke-width="2"/>'; }).join('') + '<path d="M36 40l14 10-6 4 12 10M114 36l8 14-6 2 8 14" stroke="#f1dd73" stroke-width="2.5" fill="none" stroke-linejoin="round"/>' + [[12, 14], [148, 20], [80, 12], [140, 92]].map(function (s) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="1.5" fill="#fff"/>'; }).join('');
    else if (id === 'wh_snow') g = '<path d="M0 66c30-6 60-4 90 0s50 2 70-2v36H0z" fill="#fff" stroke="#23222b" stroke-width="2"/><path d="M20 66l18-30 14 18 10-10 20 22" fill="#d7e9f4" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/>' + [[110, 20], [130, 40], [60, 18], [146, 14]].map(function (s) { return '<path d="M' + s[0] + ' ' + (s[1] - 5) + 'v10M' + (s[0] - 5) + ' ' + s[1] + 'h10" stroke="#7fb3d1" stroke-width="2" stroke-linecap="round"/>'; }).join('');
    if (id === 'forest') g = [[18, 70, 1], [42, 62, 1.3], [70, 68, 1.1], [96, 60, 1.4], [120, 70, 1], [146, 64, 1.2]].map(function (t) { var x = t[0], y = t[1], k = t[2]; return '<path d="M' + x + ' ' + (y + 30) + 'v' + (-12 * k) + '" stroke="#5b4636" stroke-width="' + (3 * k) + '"/><path d="M' + x + ' ' + (y - 26 * k) + 'l' + (14 * k) + ' ' + (26 * k) + 'h' + (-28 * k) + 'z" fill="#3f7d4a" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/><path d="M' + x + ' ' + (y - 14 * k) + 'l' + (17 * k) + ' ' + (24 * k) + 'h' + (-34 * k) + 'z" fill="#4f9159" stroke="#23222b" stroke-width="2" stroke-linejoin="round"/>'; }).join('');
    else if (id === 'grass') g = '<path d="M0 72c40-10 80-10 160 0v28H0z" fill="#a9d38b" stroke="#23222b" stroke-width="2"/>' + [12, 30, 52, 74, 96, 118, 140].map(function (x, i) { return '<path d="M' + x + ' 92c2-10 4-16 8-22M' + (x + 6) + ' 92c0-8-2-14-6-20M' + (x + 10) + ' 92c3-6 6-9 10-12" stroke="#4f9159" stroke-width="2.2" fill="none" stroke-linecap="round"/>' + (i % 2 ? '<circle cx="' + (x + 4) + '" cy="' + (66 + i) + '" r="2.6" fill="#f2c94c" stroke="#23222b" stroke-width="1"/>' : ''); }).join('') + '<path d="M18 30c10-4 18-4 26 0M100 22c12-4 22-4 30 2" stroke="#9aa5b8" stroke-width="2" fill="none" stroke-linecap="round"/>';
    else if (id === 'salt') g = '<path d="M0 66h160v34H0z" fill="#e3ded0" stroke="#23222b" stroke-width="2"/><path d="M14 80l14 4 10-6 16 8M70 74l12 8 18-4 10 8M118 82l14-6 16 6M30 92l20-2M92 92l24 2" stroke="#b5ad98" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="M98 66c0-18 8-30 14-34 2 10 8 14 12 10 2 8 0 18-4 24z" fill="#6d6a75" stroke="#23222b" stroke-width="2" stroke-linejoin="round" opacity=".55"/><text x="110" y="52" text-anchor="middle" font-size="16" fill="#fff" font-family="Long Cang, KaiTi, cursive">?</text>';
    return '<svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="100" fill="' + bgc + '"/>' + g + '</svg>';
  }
  function wildKnown(sid) { return owned(sid) ? 'own' : acc.seen && acc.seen[sid] !== undefined ? 'seen' : ''; }
  function invLine() {
    var cap = ['cap1', 'cap2', 'cap3'].map(function (k) { return ITEMS[k].name.replace('精灵捕捉装置', '') + ' ×' + (acc.items[k] || 0); }).join('　');
    var pot = ['pot100', 'pot200'].map(function (k) { return ITEMS[k].name + ' ×' + (acc.items[k] || 0); }).join('　');
    return '<div class="inv"><span><b>捕捉装置</b>　' + cap + '</span><span><b>补药</b>　' + pot + '</span>' +
      (shopOpen() ? '<button type="button" class="btn" data-goshop="1">去物资仓储兑换</button>' : '<span class="hint">在荆楚号 · 荆门 · 物资仓储读完支线后开放商城</span>') + '</div>';
  }
  // 星球的「剧情」页：主线 / 支线 / 画廊三栏，从上往下是 新 → 旧（lockBtn：有任务没完成时卡片上的按钮）
  function storyTabs(sites, lockBtn, compact) {
    var stab = ex.flSt === 'side' ? 'side' : ex.flSt === 'cg' ? 'cg' : 'main';
    var stCard = function (id) {
      var S = SITES[id], pr = prog(id), started = pr.at > 0 && !pr.done, lock = !unlocked(id);
      if (lock && !prog(S.after).done) return '';   // 前一段还没读完的不显示
      if (compact) return '<button type="button" class="planet-story-entry' + (lock ? ' locked' : '') + '" data-map-story="' + id + '"><span class="sc-tag">' + esc(S.name) + '</span><b>' + esc(S.chapter) + '</b><span class="site-st ' + (lock ? 'red' : pr.done ? 'blue' : started ? 'red' : '') + '">' + (lock ? '任务待完成' : pr.done ? '已读完' : started ? '读到一半' : '未读') + '</span><span class="planet-story-chevron" aria-hidden="true">›</span></button>';
      if (lock) return '<article class="site fl-story locked"><span class="tape r"></span><div class="site-img"><img src="' + BG[S.bg] + '" alt=""></div><div class="site-txt"><span class="sc-tag">' + S.chapter + '</span><h3>' + S.name + '</h3><p class="hint">' + S.d + '</p>' +
        '<p class="site-st red">任务：' + esc(S.needText || '') + (id === 'flora3' ? '（' + spareN() + ' / ' + SPARE_N + '）' : '') + '</p><div class="site-act">' + (lockBtn || '') + '</div></div></article>';
      return '<article class="site fl-story"><span class="tape r"></span><div class="site-img"><img src="' + BG[S.bg] + '" alt=""></div><div class="site-txt"><span class="sc-tag">' + S.chapter + '</span><h3>' + S.name + '</h3><p class="hint">' + S.d + '</p>' +
        (S.reward ? '<p class="hint">首次读完奖励：' + rwList(S.reward).filter(Boolean).join('、') + (pr.rewarded ? '（已领取）' : '') + '</p>' : '') +
        '<p class="site-st ' + (pr.done ? 'blue' : started ? 'red' : '') + '">' + (pr.done ? '已读完' : started ? '读到一半' : '未读') + '</p><div class="site-act">' +
        (started ? '<button type="button" class="btn primary" data-go="' + id + '" data-from="cont">继续剧情</button><button type="button" class="btn" data-go="' + id + '" data-from="0">从头开始</button>' : '<button type="button" class="btn primary" data-go="' + id + '" data-from="0">' + (pr.done ? '重温剧情' : '进入') + '</button>') + '</div></div></article>';
    };
    var isNew = function (id) { return unlocked(id) && !prog(id).done; };
    var mainIds = sites.filter(function (id) { return !SITES[id].side; }), sideIds = sites.filter(function (id) { return SITES[id].side; });
    var listOf = function (ids, empty) { var h = ids.slice().reverse().map(stCard).join(''); return h || '<p class="hint fl-none">' + (empty || '暂时还没有可以阅读的剧情。') + '</p>'; };
    var nM = mainIds.some(isNew), nS = sideIds.some(isNew);
    return { isNew: isNew, mainIds: mainIds, listOf: listOf, any: sites.some(isNew), html: function (empty) {
      return '<div class="fparts st-tabs" role="tablist"><button type="button" role="tab" class="tab' + (stab === 'main' ? ' on' : '') + '" data-flst="main" aria-selected="' + (stab === 'main') + '">主线' + (nM ? '<i class="q-badge">!</i>' : '') + '</button>' +
        '<button type="button" role="tab" class="tab' + (stab === 'side' ? ' on' : '') + '" data-flst="side" aria-selected="' + (stab === 'side') + '">支线' + (nS ? '<i class="q-badge">!</i>' : '') + '</button>' +
        '<button type="button" role="tab" class="tab' + (stab === 'cg' ? ' on' : '') + '" data-flst="cg" aria-selected="' + (stab === 'cg') + '">画廊</button></div>' +
        (stab === 'cg' ? cgGallery(sites) : listOf(stab === 'side' ? sideIds : mainIds, stab === 'main' ? empty : null));
    } };
  }
  function floraPage() {
    var part = ex.fpart || 'catch';
    var head = '<div class="flora-hero"><span class="tape l"></span>' + planetImg(planetOf('flora'), 150) + '<div><h3>芙罗拉星 <span class="chip ptype">草系星球</span></h3><p class="hint">地表分为丛林、草甸、盐碱地三片区域。</p>' +
      '<div class="fparts" role="tablist"><button type="button" role="tab" class="tab' + (part === 'challenge' ? ' on' : '') + '" data-fpart="challenge" aria-selected="' + (part === 'challenge') + '">挑战</button><button type="button" role="tab" class="tab' + (part === 'catch' ? ' on' : '') + '" data-fpart="catch" aria-selected="' + (part === 'catch') + '">探索</button>' + taskTab('flora', part) + '</div></div></div>';
    // 剧情页（2026-10-17）：分「主线」「支线」两栏，从上往下是 新 → 旧（2026-10-31 抽成 storyTabs，坎伯兰星也用）
    var flSites = PLANETS.filter(function (p) { return p.id === 'flora'; })[0].sites, ST = storyTabs(flSites, '<button type="button" class="btn primary" data-fpart="catch">去丛林 / 草甸</button>'), sp = ST.html;
    var isNew = ST.isNew, mainIds = ST.mainIds, listOf = ST.listOf;
    head = head + (prog('flora1').done ? '' : listOf(mainIds));
    // 有新的主线可以读时，「剧情」页签上显示红点
    var newMain = flSites.some(isNew);
    if (prog('flora1').done) head = head.replace('<div class="fparts" role="tablist">', '<div class="fparts" role="tablist"><button type="button" class="tab' + (part === 'story' ? ' on' : '') + '" data-fpart="story">剧情' + (newMain ? '<i class="q-badge">!</i>' : '') + '</button>');
    if (part === 'story') return head + sp();
    if (part === 'task') return head + planetTasks('flora');
    if (part === 'challenge') return head + chalPage('flora');
    var regs = REGIONS.filter(function (R) { return !R.record || regionOpen(R); }).map(function (R) {
      var BK = Object.keys(BOSSES).filter(function (k) { return BOSSES[k].region === R.id && bossVisible(k); })[0], locked = !prog('flora1').done;
      return '<article class="region' + (locked ? ' locked' : '') + '"><div class="rg-art">' + (R.bgs && BG[R.bgs[0]] ? '<img src="' + BG[R.bgs[0]] + '" alt="' + R.name + '">' + (R.bgs.length > 1 ? '<span class="rg-more">' + R.bgs.slice(1).map(function (k) { return '<img src="' + BG[k] + '" alt="">'; }).join('') + '</span>' : '') : regionArt(R.id)) + '</div><div class="rg-txt"><h4>' + R.name + ' <small>' + R.en + '</small></h4><p class="hint">' + R.d + '</p>' +
        (BK ? '<p class="rg-boss">BOSS · ' + BOSSES[BK].name + '　<span>' + (bossOpen(BK) ? BOSSES[BK].lv.filter(function (L, i) { return levelOpen(BK, i); }).map(function (L) { return L.diff; }).join(' / ') + ' 难度可挑战' : '暂未开放') + '</span></p>' +
          (prog('flora1').done ? '<button type="button" class="btn primary" data-field="' + R.id + '">进入' + R.name + '</button>' + (bossOpen(BK) ? '' : '<p class="hint">BOSS「' + BOSSES[BK].name + '」：' + BOSSES[BK].lv[0].lockText + '</p>') : '<button type="button" class="btn" disabled>读完主线「降临芙罗拉」后开放</button>') :
          locked ? '<p class="rg-boss">BOSS · ' + R.boss + '　<span>暂未开放</span></p>' : prog('flora1').done ? '<button type="button" class="btn primary" data-field="' + R.id + '">进入' + R.name + '</button>' : '<button type="button" class="btn" disabled>读完主线「降临芙罗拉」后开放</button>') + '</div></article>';
    }).join('');
    var sids = [];
    REGIONS.forEach(function (R) { if (R.record) return; (WILD[R.pool] || []).forEach(function (w) { if (sids.indexOf(w.sid) < 0) sids.push(w.sid); }); });
    var list = sids.map(function (sid) {
      var w, where = [];
      REGIONS.forEach(function (R) { if (R.record) return; (WILD[R.pool] || []).forEach(function (x) { if (x.sid === sid) { w = x; where.push(R.name + ' ' + x.w + '%'); } }); });
      var k = wildKnown(sid), f = form({ sid: sid, lv: w.lv[0] }), sid_ = sid;
      return '<li class="wl ' + (k || 'unk') + '">' + (k ? '<img src="' + f.img + '" alt="">' : silTag(sid_, f.stage)) + '<span><b>' + (k ? esc(f.name) : '？？？') + '</b>' + (w.rare ? '<span class="chip rare">稀有</span>' : '') +
        '<small>LV' + (w.lv[0] === w.lv[1] ? w.lv[0] + '（固定）' : w.lv[0] + '–' + w.lv[1]) + ' · 捕捉率' + w.tag + '</small><small>出现：' + where.join('，') + '</small>' +
        '<small class="wk">' + (k === 'own' ? '已捕捉' : k === 'seen' ? '见过 · 未捕捉' : '未遇见') + '</small></span></li>';
    }).join('');
    var spareTip = spareActive() ? '<div class="spare-note"><span class="tape l"></span><b>主线任务 · 引出猎杀者</b>　手下留情：现在丛林和草甸里的野生精灵不会倒下，体力剩 1 点时就会逃走，算作「假装击败」。已完成 <b>' + spareN() + ' / ' + SPARE_N + '</b>。</div>' : '';
    return head + spareTip + invLine() + '<div class="regions">' + regs + '</div>' +
      '<div class="wild-list"><h4>芙罗拉星的野生精灵</h4><ul>' + list + '</ul><p class="hint">进入丛林或草甸后，精灵会在场景里走动，点中哪只就和哪只对战。对战中可以在「道具」页使用捕捉装置和补药，使用道具会占用一回合；把它打虚弱、或让它陷入异常状态，更容易捕捉成功。打倒野生精灵会获得经验（对方等级越高越多），分给出战过的精灵，也有一部分放进经验背包；同时出战过的精灵获得学习力（对方 LV1–25 得 1 点，LV26–50 得 2 点，LV51–100 得 3 点）。捕捉不算击败，没有经验和学习力。</p></div>';
  }
  function invCopy() { var o = {}; ITEM_ORDER.forEach(function (k) { o[k] = acc.items[k] || 0; }); return o; }
  function useInv(k) { if (ITEMS[k] && ITEMS[k].en) return; acc.items[k] = Math.max(0, (acc.items[k] || 0) - 1); save(); }
  // 每天通过 PVE 战斗直接获得的经验上限（击败精灵的经验，含进经验背包的那部分；BOSS首通、任务等奖励不算）
  var PVE_XP_CAP = 1000000;   // 2026-10-17：120000 → 200000；2026-10-18：→ 400000（静默调整）；2026-10-24：→ 1000000
  function pveLeft() { var d = dayStr(); if (!acc.pveXp || acc.pveXp.d !== d) acc.pveXp = { d: d, n: 0 }; return Math.max(0, PVE_XP_CAP - acc.pveXp.n); }
  // 击败一只精灵：经验 = 等级² × 2 + 20；学习力按对方等级 1 / 2 / 3 点
  function foeExp(lv) { return ACC.foeExp(lv); }   // 2026-10-24：减半（不公开）
  function foeEv(lv) { return ACC.foeEv(lv); }
  function battleRewards(team, seen, downs) {
    downs = downs || []; if (!downs.length) return [];
    var parts = team.filter(function (x, i) { return seen && seen[i]; }); if (!parts.length) parts = team.slice(0, 1);
    var xp = 0, ev = 0; downs.forEach(function (d) { xp += foeExp(d.lv); ev += foeEv(d.lv); });
    var raw = xp, left = pveLeft(); xp = Math.min(xp, left); acc.pveXp.n += xp;
    var share = Math.floor(xp * 0.7 / parts.length), pool = xp - share * parts.length, out = [];
    if (xp > 0) {
      earn('battle', '', { exp: pool });
      out.push('击败了 ' + downs.length + ' 只精灵，共获得 ' + fmt(xp) + ' 点经验' + (xp < raw ? '（今天的战斗经验已达上限 ' + fmt(PVE_XP_CAP) + '）' : '') + '：');
      var lines = parts.map(function (m) { return gainExp(m, share); }).filter(Boolean);
      out.push(lines.join(''));
      out.push('经验背包 +' + fmt(pool) + '。');
    } else out.push('击败了 ' + downs.length + ' 只精灵。今天通过战斗获得的经验已达上限（' + fmt(PVE_XP_CAP) + '），明天再来吧。');
    var got = giveEv(parts.map(function (x) { return x.u; }), ev);
    if (got.length) out.push(got.join('、') + (got.length > 1 ? ' 各' : ' ') + '获得 ' + ev + ' 点学习力。');
    save(); return out;
  }
  /* ---------- 野外场景：精灵在各自的范围内走动，点中才开战 ----------
   * 种类、等级、捕捉率、异色在出现时就用 rollWild 抽好，点到的就是打到的。
   * 芙罗拉的瘴气仍在点击进入战斗时判定。回到场景时，这只离开，再抽一只补上同一片范围。 */
  var FIELD_SLOTS = [
    { hx: 22, hy: 72, r: 10 },
    { hx: 42, hy: 56, r: 9 },
    { hx: 64, hy: 74, r: 10 },
    { hx: 82, hy: 58, r: 8 }
  ];
  var fields = {}, fieldTick = null, fieldRefresh = null;
  // 采集点的位置写死，不放进 fields：换一批精灵、重新进入区域都不会挪走或再抽一次
  var GATHER_SPOTS = [
    { x: 18, y: 86 },
    { x: 78, y: 46 }
  ];
  var GATHER = RW.GATHER;
  function gatherRec() {
    var day = dayNum(Date.now());
    if (!acc.gather || acc.gather.day !== day || !acc.gather.got) acc.gather = { day: day, got: {} };
    return acc.gather;
  }
  function gatherKey(rid, i) { return rid + ':' + i; }
  function gatherNodesHTML(rid, scene, n) {
    var g = GATHER[rid]; if (!g || !GATHER_ITEMS[g.item]) return '';
    var got = gatherRec().got, name = GATHER_ITEMS[g.item].name;
    return GATHER_SPOTS.map(function (s, i) {
      if (n && i % n !== scene) return '';   // 采集点分散在不同场景里
      var done = !!got[gatherKey(rid, i)];
      return '<button type="button" class="wf-node' + (done ? ' done' : '') + '" data-gather="' + i + '" style="left:' + s.x + '%;top:' + s.y + '%" title="' + (done ? '今天已采集' : '采集' + name + ' ×' + g.n) + '" aria-label="' + (done ? name + '，今天已经采集过' : '采集' + name + ' ×' + g.n) + '"><i class="wf-gem" aria-hidden="true"></i><span>' + (done ? '已采集' : name) + '</span></button>';
    }).join('');
  }
  function gatherAt(i) {
    if (ex.fighting) return;
    var R = regionById(ex.region), g = R && GATHER[R.id];
    if (!g || i < 0 || i >= GATHER_SPOTS.length) return;
    var key = gatherKey(R.id, i), name = GATHER_ITEMS[g.item].name;
    if (gatherRec().got[key]) { toast('这个采集点今天已经采过了，明天再来。'); return; }
    txRun('gather', { rid: R.id, i: i }, function (r) {   // 规则在 js/engine/world.js（服务器结算）
      toast('采集到了「' + name + '」×' + r.n + (r.herb ? '，另外找到了药草种子 ×4' : '') + '，已放入储存箱。');
      var el = document.querySelector('#wf-scene [data-gather="' + i + '"]');
      if (!el) return;
      el.classList.add('done');
      el.title = '今天已采集';
      el.setAttribute('aria-label', name + '，今天已经采集过');
      var sp = el.querySelector('span'); if (sp) sp.textContent = '已采集';
    });
  }
  /* ---------- 一碗饭和米饭火鸡 ----------
   * 芙罗拉星的野外战斗：每击败一只野生精灵，10% 掉落水稻种子。种植园 12 小时收获米饭 ×250，冶炼坊 500 粒米饭 = 一碗饭。
   * 一碗饭可以放在庞贝星熔岩原的任意一个场景（acc.riceBowl = { rid, si }），之后这个场景每次刷新精灵有 2% 是米饭火鸡（平时不出现）。
   * 捕捉或击败这只米饭火鸡后，这碗饭被吃掉（acc.riceBowl 清空）；逃跑或输了，饭还在。 */
  var RICE = PVE.RICE;   // 规则在 js/engine/pve.js（服务器和浏览器共用）
  function riceBowlAt(rid, si) { var b = acc && acc.riceBowl; return !!(b && b.rid === rid && b.si === si); }
  function riceSpawn(R, slot) {
    if (slot.si == null || !riceBowlAt(R.id, slot.si) || Math.random() >= RICE.chance) return null;
    var w = (WILD[R.pool] || []).filter(function (x) { return x.sid === RICE.sid; })[0] || { sid: RICE.sid, lv: [RICE.lv, RICE.lv], rate: RICE.rate, tag: '中等', rare: true };
    return { w: w, lv: w.lv[0], bait: true };
  }
  function riceBowlHTML(R, si) {
    if (RICE.regions.indexOf(R.id) < 0) return '';
    if (riceBowlAt(R.id, si)) return '<div class="wf-bowl" title="一碗米饭，等着爱吃米饭的精灵来吃"><span class="wf-bowl-ic" aria-hidden="true">' + H.itemIcon('c_bowl') + '</span><span>一碗米饭</span></div>';
    if (acc.riceBowl || !(acc.items.c_bowl > 0)) return '';
    return '<button type="button" class="wf-bowl put" data-bowl="1"><span class="wf-bowl-ic" aria-hidden="true">' + H.itemIcon('c_bowl') + '</span><span>放下一碗饭</span></button>';
  }
  /* ---------- 三峡能源核心 · 采矿（2026-10-19） ----------
   * 荆楚号 · 宜昌的能源核心主人日透骨消：答对考核题（10 题对 7 题）领挖矿钻头（永久，耐久 80 次，5 题对 3 题修满）。
   * 芙罗拉星、坎伯兰星的每个野外场景里各有一处矿点（马亚尔煤炭 / 铁矿交替），每处每天挖 1 次，挖一次要等 10 秒。
   * 矿石在能源核心换能量，每天最多换 MINE.cap 能量。题库在 js/data/xcq.js（编码过） */
  var DRILL_MAX = TX.D.DRILL_MAX, DRILL_LOW = 0.2;   // 钻头耐久：挖一次 −1，满 80；低于 20% 挖完会提醒；在能源核心答 5 题对 3 题修满
  var MINE = { regions: ['forest', 'grass', 'kb_surf', 'kb_sea', 'kb_deep'], spot: { x: 10, y: 92 }, sec: 10, n: [2, 3], price: TX.D.MINE_PRICE, cap: TX.D.MINE_CAP, quiz: 10, pass: 7, hard: 2 };
  function mineRec() { return TX.mineRec(acc, Date.now()); }   // 规则在 js/engine/tx.js
  function drill() { return acc.drill || null; }   // { dur }：领过钻头就一直有，耐久用完要修
  function oreKind(si) { return si % 2 ? 'm_fe' : 'm_cu'; }
  function oreImage(k) { return '<img class="ore-ic" src="images/items/ore_' + (k === 'm_fe' ? 'iron' : 'coal') + '.png" alt="">'; }
  function oreHTML(R, F, si) {
    if (MINE.regions.indexOf(R.id) < 0) return '';
    var k = oreKind(si), done = !!mineRec().got[R.id + ':' + si], nm = MATS[k].name;
    return '<button type="button" class="wf-ore ' + (k === 'm_fe' ? 'fe' : 'cu') + (done ? ' done' : '') + '" data-ore="' + si + '" style="left:' + MINE.spot.x + '%;top:' + MINE.spot.y + '%" title="' + (done ? '今天已经挖过了' : nm) + '">' + oreImage(k) + '<span>' + nm + (done ? '（已挖）' : '') + '</span></button>';
  }
  function mineOre(si) {
    si = +si; var R = regionById(ex.region), F = R && fields[R.id]; if (!F || ex.fighting || MINE.regions.indexOf(R.id) < 0) return;
    var M0 = mineRec(), key = R.id + ':' + si;
    if (M0.got[key]) { toast('这处矿点今天已经挖过了，明天再来吧。'); return; }
    if (!drill()) { toast(!coreOpen() ? '这是一处矿点。读完荆楚号 · 宜昌的支线「三峡能源核心」，就能领钻头来挖了。' : '需要挖矿钻头才能采矿。去荆楚号 · 宜昌的「三峡能源核心」找日透骨消领一个吧。'); return; }
    if (drill().dur <= 0) { toast('挖矿钻头的耐久度用完了，去荆楚号 · 宜昌的「三峡能源核心」找日透骨消修一下吧。'); return; }
    if ($('mine-dlg')) return;
    txRun('mine', { a: 'start', rid: R.id, si: si }, function () { mineDlg(si); });   // 开挖、挖完都由服务器结算（js/engine/world.js）
  }
  function mineDlg(si) {
    var k = oreKind(si), d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'mine-dlg';
    d.innerHTML = '<div class="soc-box mine-box" role="dialog" aria-modal="true" aria-label="采矿"><span class="tape l"></span><span class="tape r"></span><h2>正在采集' + MATS[k].name + '</h2>' +
      '<div class="mine-drill ' + (k === 'm_fe' ? 'fe' : 'cu') + '" aria-hidden="true">' + oreImage(k) + '<i class="drill-bit"></i></div>' +
      '<div class="mine-bar"><i id="mine-fill"></i></div><p class="hint" id="mine-left">钻头转起来了……还要 ' + MINE.sec + ' 秒</p>' + '<p class="hint drill-dur">钻头耐久度 ' + drill().dur + ' / ' + DRILL_MAX + '</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-minex="1">先不挖了</button></div></div>';
    document.body.appendChild(d);
    var t0 = Date.now(), tm = setInterval(function () {
      var f = Math.min(1, (Date.now() - t0) / (MINE.sec * 1000)), el = $('mine-fill'); if (!el) { clearInterval(tm); return; }
      el.style.width = (f * 100) + '%'; $('mine-left').textContent = f < 1 ? '钻头转起来了……还要 ' + Math.ceil(MINE.sec * (1 - f)) + ' 秒' : '挖到了！';
      if (f >= 1) {
        clearInterval(tm);
        var fin = function (tries) {
          txRun('mine', { a: 'end' }, function (r) {
            var du = r.dur;
            $('mine-left').textContent = '挖到了！' + MATS[r.k].name + ' ×' + r.n;
            var dd = d.querySelector('.drill-dur'); if (dd) dd.textContent = '钻头耐久度 ' + du + ' / ' + DRILL_MAX;
            if (du < DRILL_MAX * DRILL_LOW) {   // 耐久不足：在采矿弹窗里提醒，点了才关
              $('mine-left').innerHTML = '挖到了！' + MATS[r.k].name + ' ×' + r.n + '<br><b class="red">' + (du <= 0 ? '钻头的耐久度用完了！' : '钻头耐久度即将不足（' + du + ' / ' + DRILL_MAX + '）') + '</b>去荆楚号 · 宜昌的三峡能源核心找日透骨消修复吧。';
              var ft = d.querySelector('.soc-foot'); ft.innerHTML = '<button type="button" class="btn primary" data-mineok="1">知道了</button>';
            } else setTimeout(function () { d.remove(); renderField(); igCheck(); }, 800);
          }, function (err) {
            if (err === '还没挖完' && tries < 3) { setTimeout(function () { fin(tries + 1); }, 600); return; }
            if (err === '' && tries < 10) { setTimeout(function () { fin(tries + 1); }, 300); return; }   // 上一笔交易还没结束
            $('mine-left').textContent = err || '没挖到，稍后再试试。';
          });
        };
        fin(0);
      }
    }, 100);
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-minex]')) { clearInterval(tm); d.remove(); }
      if (e.target.closest('[data-mineok]')) { d.remove(); renderField(); igCheck(); }
    });
  }
  // 题库：解码 js/data/xcq.js
  var XQ = null;
  function xcqBank() {
    if (XQ) return XQ; if (typeof XCQ === 'undefined') return [];
    try { var key = 'sanxia-LZSLFX', bin = atob(XCQ), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i) ^ key.charCodeAt(i % key.length); XQ = JSON.parse(new TextDecoder('utf-8').decode(u)); } catch (e) { XQ = []; }
    return XQ;
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function lzDlg(lines, btns) {
    var d = document.createElement('div'); d.className = 'soc-dlg npc-dlg';
    d.innerHTML = '<div class="soc-box npc-box" role="dialog" aria-modal="true" aria-label="日透骨消"><span class="tape l"></span><span class="tape r"></span>' +
      '<img class="npc-face lz-face" src="' + CHARS.rtg + '" alt="日透骨消"><div class="npc-say"><span class="step">日透骨消 · 三峡能源核心主人</span>' + lines.map(function (x, i) { return '<p class="' + (i ? 'hint' : 'npc-line') + '">' + x + '</p>'; }).join('') + '</div>' +
      '<div class="soc-foot">' + btns.map(function (b, i) { return '<button type="button" class="btn' + (i === btns.length - 1 ? ' primary' : ' ghost') + '" data-lzb="' + i + '"' + (b[2] ? ' disabled' : '') + '>' + esc(b[0]) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { var b = e.target.closest('[data-lzb]'); if (e.target === d || b) { d.remove(); var fn = b && btns[+b.dataset.lzb][1]; if (fn) fn(); } });
  }
  /* ---------- 新支线提醒（2026-10-19）：有新开放的支线时，进游戏弹一次窗告诉玩家 ----------
   * acc.sideSeen 记着已经提醒过的支线；第一次运行时把现有的支线都记为看过（这次新加的 SIDE_NEW 除外） */
  var SIDE_NEW = ['core'];
  function sideCheck() {
    if (ex.baseEdit || !ready() || !acc.introDone || ex.fighting || ex.view === 'vn' || document.querySelector('.soc-dlg') || ($('battle') && !$('battle').hidden)) return;
    if (!acc.sideSeen) { acc.sideSeen = {}; Object.keys(SITES).forEach(function (id) { if (SITES[id].side && SIDE_NEW.indexOf(id) < 0) acc.sideSeen[id] = 1; }); save(); }
    var nw = Object.keys(SITES).filter(function (id) { var S = SITES[id]; return S.side && !S.event && !acc.sideSeen[id] && !prog(id).done && unlocked(id) && (!S.dept || deptOpen(S.dept)); });
    if (!nw.length) return;
    nw.forEach(function (id) { acc.sideSeen[id] = 1; }); save();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'side-dlg';
    d.innerHTML = '<div class="soc-box side-new" role="dialog" aria-modal="true" aria-label="新的支线任务"><span class="tape l"></span><span class="tape r"></span><span class="step">新的支线任务</span><h2>有新的支线任务开放了！</h2><ul>' +
      nw.map(function (id) { var S = SITES[id], P = planetOf(S.planet); return '<li><b>' + esc(S.chapter) + '</b><small>' + esc(P ? P.name : '') + (S.dept ? ' · ' + S.dept + ' · ' + (DEPTS[S.dept] ? DEPTS[S.dept][0] : '') : ' · ' + S.name) + '</small><p class="hint">' + esc(S.d) + '</p></li>'; }).join('') +
      '</ul><div class="soc-foot"><button type="button" class="btn ghost" data-sidex="1">知道了</button><button type="button" class="btn primary" data-sidego="' + nw[0] + '">去看看</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-sidex]')) { d.remove(); return; }
      var g = e.target.closest('[data-sidego]'); if (!g) return; d.remove();
      guideGo(g.dataset.sidego, 'story');
    });
  }
  setInterval(sideCheck, 3000);
  /* ---------- 新手指引（2026-10-24）：弹窗提醒继续主线、去野外捕捉精灵 ----------
   * 主线：下一段可以读了、或者还差任务才能读时，各提醒一次（acc.guide.main 记着提醒过哪一段的哪种状态）
   * 捕捉：能进野外以后，精灵还很少的话提醒一次（acc.guide.caught） */
  function mainNext() { var ids = Object.keys(SITES).filter(function (id) { var S = SITES[id]; return !S.side && !prog(id).done && (!S.after || prog(S.after).done); }); return ids[0] || null; }
  function guideGo(id, part) {
    var S = SITES[id], P = planetOf(S.planet);
    if (P && P.wild) { planetMapEnter(P.id, null, null, part, { story: part === 'story' ? id : null }); return; }
    ex.planet = S.planet;
    if (S.dept) { go('explore'); teleport(S.dept); return; }
    ex.view = 'sites'; ex.fpart = part;
    go('explore');
  }
  function guidePop(step, title, html, btn, fn) {
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'guide-dlg';
    d.innerHTML = '<div class="soc-box side-new" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><span class="tape l"></span><span class="tape r"></span><span class="step">' + esc(step) + '</span><h2>' + esc(title) + '</h2>' + html +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-gdx="1">知道了</button><button type="button" class="btn primary" data-gdgo="1">' + esc(btn) + '</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-gdx]')) { d.remove(); return; }
      if (e.target.closest('[data-gdgo]')) { d.remove(); fn(); }
    });
  }
  function guideCheck() {
    if (destinationLoad || ex.baseEdit || !ready() || ex.fighting || ex.view === 'vn' || ex.mode || document.querySelector('.soc-dlg') || ($('battle') && !$('battle').hidden)) return;
    if (!acc.guide) acc.guide = {};
    var G = acc.guide, id = mainNext();
    if (G.coach || (page === 'explore' && ex.view === 'field' && ex.planet === 'flora' && !prog('flora1').done && floraMapHint())) return;
    if (id) {
      var S = SITES[id], ok = unlocked(id), key = id + (ok ? ':open' : ':need');
      if (G.main !== key && (ok || S.needText)) {
        G.main = key; save();
        var P = planetOf(S.planet), where = (P ? P.name : '') + (S.dept ? ' · ' + (DEPTS[S.dept] ? DEPTS[S.dept][0] : S.dept) : ' · ' + S.name);
        if (ok) guidePop('主线指引', '继续主线：' + S.chapter, '<p class="hint">' + esc(where) + '</p><p>' + esc(S.d) + '</p>', '前往', function () { guideGo(id, id === 'flora1' && floraMapHint() ? null : 'story'); });
        else guidePop('主线指引', '下一段主线：' + S.chapter, '<p>要继续主线，先完成这个任务：</p><p><b class="red">' + esc(S.needText) + '</b></p>', '去完成', function () {
          if (id === 'flora4') guideGo('travelcat', 'story');
          else guideGo(id, id === 'flora3' ? 'map' : id === 'flora7' ? 'task' : 'story');
        });
        return;
      }
    }
    if (!G.caught && prog('flora1').done && acc.mons.length < 3) {
      G.caught = 1; save();
      guidePop('新手指引', '去野外捕捉精灵吧', '<p>芙罗拉星的丛林和草甸里有很多野生精灵。点场景里走动的精灵就能和它对战，在对战的「道具」页使用捕捉装置就能把它收进队伍。</p><p class="hint">打到对方体力越低、对方身上有异常状态，越容易捕捉成功。捕捉装置可以在荆楚号 · 荆门 · 物资仓储的商城兑换。</p>', '跟着指引去捕捉', coachStart);
    }
  }
  setInterval(guideCheck, 4000);
  /* 捕捉指引：星际探索 → 芙罗拉星 → 小地图 → 草甸或丛林 → 点走动的精灵。 */
  function coachStart() { if (!acc.guide) acc.guide = {}; acc.guide.coach = 1; save(); coachTick(); }
  function coachEnd(msg) { if (acc.guide) { acc.guide.coach = 0; save(); } coachClear(); if (msg) toast(msg); }
  function coachClear() { var b = $('coach'); if (b) b.remove(); document.querySelectorAll('.coach-hl').forEach(function (x) { x.classList.remove('coach-hl'); }); }
  function coachVis(sel) { var L = document.querySelectorAll(sel); for (var i = 0; i < L.length; i++) if (L[i].offsetParent !== null && !L[i].disabled) return L[i]; return null; }
  var coachKey = '';
  function coachTick() {
    if (!acc || !acc.guide || !acc.guide.coach) { if ($('coach')) coachClear(); return; }
    var battleOn = $('battle') && !$('battle').hidden;
    if (!ready() || ex.mode || ex.view === 'vn' || document.querySelector('.soc-dlg') || battleOn) {
      if (battleOn && page === 'explore' && ex.view === 'field') { coachEnd(); return; }   // 已经在野外打起来了：指引结束
      coachClear(); return;
    }
    var t = null, step = '', txt = '', btn = '';
    if (page !== 'explore') { t = coachVis('#mainnav [data-page="explore"]'); step = '第 1 步'; txt = '打开「星际探索」'; }
    else if (ex.view === 'planets') { t = coachVis('#pg-explore [data-planet="flora"]'); if (ex.starMap === 'earth') { t = coachVis('#pg-explore [data-star-map="mayar"]'); step = '第 2 步'; txt = '切换到「马亚尔星系」'; } else { step = '第 2 步'; txt = '选择芙罗拉星'; } }
    else if (ex.view === 'field' && ex.planet === 'flora') {
      if (!acc.guide.floraMap || (ex.region !== 'grass' && ex.region !== 'forest')) { t = coachVis('#pg-explore [data-map-panel="map"]'); step = '第 3 步'; txt = '打开「小地图」，选择丛林或草甸。'; }
      else { step = '最后一步'; txt = '点场景里走动的精灵和它对战。对战时打开「道具」页，投出捕捉装置就能收服它（把它打虚弱更容易成功）。'; }
    }
    else { step = '第 1 步'; txt = '先回到星际探索的星球列表'; btn = '<button type="button" class="btn primary" data-coachback="1">回到星球列表</button>'; }
    var key = page + '|' + ex.view + '|' + ex.planet + '|' + ex.fpart + '|' + step;
    document.querySelectorAll('.coach-hl').forEach(function (x) { if (x !== t) x.classList.remove('coach-hl'); });
    if (t) t.classList.add('coach-hl');
    var b = $('coach');
    if (!b) {
      b = document.createElement('div'); b.id = 'coach'; b.className = 'coach'; document.body.appendChild(b);
      b.addEventListener('click', function (e) {
        if (e.target.closest('[data-coachx]')) { coachEnd('捕捉指引已关闭。'); return; }
        if (e.target.closest('[data-coachback]')) { ex.starMap = 'mayar'; ex.view = 'planets'; renderExplore(); coachTick(); }
      });
    }
    var html = '<span class="co-step">捕捉指引 · ' + step + '</span><b>' + txt + '</b>' + btn + '<button type="button" class="co-x" data-coachx="1" aria-label="关闭指引">跳过</button>';
    if (b._h !== html) { b.innerHTML = html; b._h = html; }
    if (key !== coachKey) { coachKey = key; if (t) try { t.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); } catch (er) {} }
    if (t) {
      var r = t.getBoundingClientRect(), bw = b.offsetWidth, bh = b.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
      var top = r.bottom + 10 + bh < vh ? r.bottom + 10 : Math.max(8, r.top - bh - 10);
      b.style.left = Math.min(vw - bw - 8, Math.max(8, r.left + r.width / 2 - bw / 2)) + 'px'; b.style.top = top + 'px'; b.style.bottom = 'auto'; b.classList.remove('free');
    } else { b.style.left = ''; b.style.top = ''; b.style.bottom = ''; b.classList.add('free'); }
  }
  setInterval(coachTick, 250);
  /* 做题大王争霸赛（2026-10-19）：进游戏后先读一次赛事状态。报名期间还没报名的弹报名窗（每次打开游戏一次）；没看过的全服公告补弹最新一条 */
  var ctPopped = false;
  function ctPopCheck() {
    if (ex.baseEdit || !ready() || !acc.introDone || battlePending() || ex.fighting || ex.view === 'vn' || ($('battle') && !$('battle').hidden)) return;
    if (!CT.data) { if (!CT.busy && !CT.err) contestLoad(); return; }
    if (document.querySelector('.soc-dlg') || document.querySelector('.ctd')) return;
    if (ctNoticeQ.length) { ctNoticePop(ctNoticeQ.shift()); return; }
    if (ctPopped) return;
    ctPopped = true;
    var D = CT.data;
    if (!acc.ctSeen) acc.ctSeen = {};
    var unseen = (D.notices || []).filter(function (n) { return !acc.ctSeen[n.id]; });
    if (unseen.length) { unseen.slice(0, -1).forEach(function (n) { acc.ctSeen[n.id] = 1; }); ctNoticePop(unseen[unseen.length - 1]); return; }
    if (D.status !== 'signup' || contestMe()) return;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'ct-dlg';
    d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" aria-label="' + CONTEST.name + '"><span class="tape l"></span><span class="tape r"></span><span class="step">飞船终端 · 争霸赛</span><h2>' + CONTEST.name + ' 报名中！</h2>' +
      '<p>做题家们，比一比谁才是真正的做题大王！' + (D.drawAt ? '抽签将在 ' + bjText(D.drawAt) + ' 开始，开始即截止报名。' : '报名满 ' + D.min + ' 人后确定抽签时间。') + '</p><p class="hint">已报名 <b>' + (D.count || 0) + '</b> 人。所有参赛者都有神秘精灵兑换券和大量经验奖励。也可以之后在星图上空间站右边的「争霸赛」报名。</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-ctx="1">稍后再说</button><button type="button" class="btn primary" data-ctgo="1">立即报名</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-ctx]')) { d.remove(); return; }
      if (e.target.closest('[data-ctgo]')) { d.remove(); contestSign(); }
    });
  }
  setInterval(ctPopCheck, 3000);
  /* ---------- 召唤：圣晶石召唤 / 友情点召唤 / 召唤代币商店。规则在 js/engine/summon.js ---------- */
  var WARM_SUMMON_GIFT = 'warm20261209';
  var SUM_POOL_LABELS = { saint:'圣晶石召唤', friend:'友情点召唤' };
  function sumRec() { return acc.sum || { n: 0, free: 0, pity: 0, fsDay: '', m: '', buy: {} }; }
  function sumGain(g) {   // 一条召唤结果 → { k: 图标键, t: 文字, c: 稀有度 }
    var c = g.up ? 'up' : g.rare ? 'gold' : g.lim || g.chip ? 'hi' : g.ins ? 'mid' : '';
    if (g.exp) return { k: 'exp', t: '经验 ×' + fmt(g.exp), c: c };
    if (g.energy) return { k: 'energy', t: '能量 ×' + fmt(g.energy), c: c };
    var k = Object.keys(g.items || {})[0]; return { k: k, t: itemName(k) + (g.items[k] > 1 ? ' ×' + fmt(g.items[k]) : ''), c: c };
  }
  var SUM_GLYPH = '✦◇⟡✧◆❖✶⟐✷◈';
  function sumCircle() {   // 召唤阵（原创 SVG）：外圈符文、内圈六芒星
    var runes = ''; for (var i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2; runes += '<text x="' + (200 + 168 * Math.cos(a)).toFixed(1) + '" y="' + (200 + 168 * Math.sin(a)).toFixed(1) + '" transform="rotate(' + (i * 15 + 90) + ' ' + (200 + 168 * Math.cos(a)).toFixed(1) + ' ' + (200 + 168 * Math.sin(a)).toFixed(1) + ')">' + SUM_GLYPH[i % SUM_GLYPH.length] + '</text>'; }
    var tri = function (r, rot) { var p = []; for (var j = 0; j < 3; j++) { var a = (j / 3 * 360 + rot) * Math.PI / 180; p.push((200 + r * Math.cos(a)).toFixed(1) + ',' + (200 + r * Math.sin(a)).toFixed(1)); } return '<polygon points="' + p.join(' ') + '"/>'; };
    return '<svg class="sa-circle" viewBox="0 0 400 400" aria-hidden="true"><g class="sa-r1"><circle cx="200" cy="200" r="190"/><circle cx="200" cy="200" r="150"/><g class="sa-runes">' + runes + '</g></g>' +
      '<g class="sa-r2">' + tri(140, -90) + tri(140, 90) + '<circle cx="200" cy="200" r="100"/></g><g class="sa-r3"><circle cx="200" cy="200" r="60"/>' + [0, 45, 90, 135].map(function (d) { return '<line x1="200" y1="130" x2="200" y2="270" transform="rotate(' + d + ' 200 200)"/>'; }).join('') + '</g></svg>';
  }
  function playSummon(list, pool) {
    var G = list.map(sumGain), best = G.some(function (x) { return x.c === 'up'; }) ? 'up' : G.some(function (x) { return x.c === 'gold'; }) ? 'gold' : 'blue';
    var d = document.createElement('div'); d.className = 'sum-anim ' + best + (pool === 'friend' ? ' fr' : ''); d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '召唤结果');
    d.innerHTML = '<div class="sa-stage">' + sumCircle() + '<div class="sa-core"></div><div class="sa-flash"></div></div>' +
      '<div class="sa-res" hidden><h3>召唤结果</h3><div class="sa-grid">' + G.map(function (x) { return '<div class="sa-card ' + x.c + '"><span class="sa-ic">' + H.itemIcon(x.k) + '</span><b>' + esc(x.t) + '</b>' + (x.c === 'up' ? '<i>UP</i>' : '') + '</div>'; }).join('') + '</div>' +
      '<div class="sa-foot"><button type="button" class="btn primary" data-sax="1">确定</button></div></div><button type="button" class="btn ghost sa-skip" data-saskip="1">跳过</button>';
    document.body.appendChild(d); bgmScene();
    var shown = false, show = function () {
      if (shown || !d.isConnected) return;
      shown = true; d.classList.add('done'); d.querySelector('.sa-res').hidden = false;
      var sk = d.querySelector('.sa-skip'); if (sk) sk.remove();
      HSREWARD.reveal(d, '.sa-card');
    };
    setTimeout(function () { d.classList.add('burst'); }, 2600);
    setTimeout(show, 3300);
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-saskip]')) { show(); return; }
      if (e.target.closest('[data-sax]')) { d.remove(); bgmScene(); renderRes(); if (ex.view === 'summon') renderSummon(); }
    });
  }
  function doSummon(pool, n, free) {
    if (ex.sumBusy || document.querySelector('.sum-anim')) return;
    ex.sumBusy = true;
    var tokens = acc.items.sumTok || 0;
    txRun('summon', { pool: pool, n: n, free: !!free }, function (r) {
      var prizes = r.list || [], gained = (acc.items.sumTok || 0) - tokens;
      if (gained > 0) prizes = prizes.concat({ items:{ sumTok:gained } });
      igSeen(); ex.sumBusy = false; renderRes(); renderSummon(); playSummon(prizes, pool);
    }, function (err) { ex.sumBusy = false; if (err) toast(err); });
  }
  function summonPanel(title, opener, markup) {
    var d = document.createElement('dialog');
    d.id = 'summon-panel'; d.className = 'soc-box summon-panel';
    d.setAttribute('aria-labelledby', 'sum-panel-title');
    d.innerHTML = '<header><h2 id="sum-panel-title">' + esc(title) + '</h2><button type="button" class="btn ghost" data-sum-close autofocus>关闭</button></header>' + markup;
    function close(e) {
      if (e) e.preventDefault();
      if (d.dataset.busy) return;
      if (d.close) d.close();
      d.remove();
      var trigger = opener.isConnected ? opener : $('pg-explore').querySelector(opener.hasAttribute('data-sumgift') ? '[data-sumgift]' : '[data-sumhistory]');
      if (trigger) trigger.focus({ preventScroll:true });
    }
    d.querySelector('[data-sum-close]').addEventListener('click', close);
    d.addEventListener('cancel', close);
    d.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') close(e);
    });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    return d;
  }
  function warmSummonClaimed() { return !!(acc.gifts && acc.gifts[WARM_SUMMON_GIFT]); }
  function showWarmSummonGift(opener) {
    var count = TX.D.GIFTS[WARM_SUMMON_GIFT].items.g_core, claimed = warmSummonClaimed();
    var signedIn = window.CLOUD && CLOUD.user();
    var d = summonPanel('温暖礼包', opener, '<div class="sum-warm-body"><div class="sum-warm-reward">' +
      H.itemIcon('g_core') + '<strong>圣晶石 ×' + count + '</strong></div>' +
      '<p class="hint" data-sum-claim-status role="status">' + (claimed ? '已放入储存箱。' : signedIn ? '每个账号限领一次。' : '登录后即可领取。') + '</p>' +
      '<button type="button" class="btn primary" data-sum-claim' + (claimed || !signedIn ? ' disabled' : '') + '>' + (claimed ? '已领取' : '领取礼包') + '</button></div>');
    var button = d.querySelector('[data-sum-claim]'), status = d.querySelector('[data-sum-claim-status]');
    button.addEventListener('click', function () {
      if (d.dataset.busy || warmSummonClaimed()) return;
      d.dataset.busy = '1'; button.disabled = true; button.textContent = '领取中…';
      txRun('compGift', { id: WARM_SUMMON_GIFT }, function () {
        delete d.dataset.busy;
        igSeen();
        renderRes();
        if (page === 'explore' && ex.view === 'summon') renderSummon();
        button.textContent = '已领取'; status.textContent = '圣晶石已放入储存箱。';
        HSREWARD.reveal(d, '.sum-warm-reward');
      }, function (err) {
        delete d.dataset.busy;
        var already = err === '已经领过了';
        button.disabled = already; button.textContent = already ? '已领取' : '领取礼包';
        status.textContent = err || '暂时无法领取，请稍后重试。';
      });
    });
  }
  function summonHistoryRow(row) {
    var date = new Date(row.at), fmtDate = date.toLocaleString('zh-CN', {
      timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false
    });
    var prizes = row.draws, label = SUM_POOL_LABELS[row.pool], totals = row.totals;
    if (totals) {
      prizes = [];
      if (totals.exp) prizes.push({ exp: totals.exp });
      if (totals.energy) prizes.push({ energy: totals.energy });
      var featured = row.pool === 'saint' && SUMMON.banner(row.at).ess;
      Object.keys(totals.items).forEach(function (k) {
        var reward = {}; reward[k] = totals.items[k];
        prizes.push({ items: reward, up: k === featured });
      });
    }
    var note = row.free ? (row.n === 10 ? '免费十连' : '免费召唤') :
      '消耗 ' + fmt(row.cost) + (row.pool === 'saint' ? ' 圣晶石' : ' 友情点');
    return '<li class="sum-history-row"><div class="sum-history-head"><strong>' + label + ' ×' + row.n + '</strong>' +
      '<time datetime="' + date.toISOString() + '">' + esc(fmtDate) + '</time></div><p class="hint">' + note +
      (row.tokens ? ' · 召唤代币 +' + fmt(row.tokens) : '') + (totals ? ' · 奖励合计' : '') + '</p><ul class="sum-history-prizes">' +
      (prizes || []).map(sumGain).map(function (prize) {
        return '<li' + (prize.c === 'up' ? ' class="sum-history-up"' : '') + '>' + H.itemIcon(prize.k) + '<span>' +
          esc(prize.t) + '</span>' + (prize.c === 'up' ? '<small>UP</small>' : '') + '</li>';
      }).join('') + '</ul></li>';
  }
  function showSummonHistory(opener) {
    var d = summonPanel('抽卡记录', opener, '<nav class="sum-history-tabs" aria-label="按卡池筛选">' +
      [['', '全部'], ['saint', '圣晶石'], ['friend', '友情点']].map(function (x) {
        return '<button type="button" class="tab' + (x[0] ? '' : ' on') + '" data-history-pool="' + x[0] + '" aria-pressed="' + !x[0] + '">' + x[1] + '</button>';
      }).join('') + '</nav><div class="sum-history-scroll"><ol class="sum-history-list" aria-label="召唤记录"></ol>' +
      '<p class="hint sum-history-message" role="status"></p><button type="button" class="btn ghost" data-history-more hidden>加载更多</button></div>');
    d.classList.add('summon-history-panel');
    var list = d.querySelector('.sum-history-list'), message = d.querySelector('.sum-history-message'), more = d.querySelector('[data-history-more]');
    var pool = '', cursor = null, ticket = 0, pending = false;
    function fetchPage(reset) {
      if (!reset && pending) return;
      if (reset) { cursor = null; list.innerHTML = ''; d.querySelector('.sum-history-scroll').scrollTop = 0; }
      var req = ++ticket;
      more.hidden = true;
      if (!window.CLOUD || !CLOUD.user()) { message.textContent = '登录后即可查看账号的抽卡记录。'; return; }
      pending = true; message.textContent = '正在读取记录…';
      function fail(text) {
        if (!d.isConnected || req !== ticket) return;
        pending = false; message.textContent = text || '网络连接失败，请重试。';
        more.hidden = false; more.textContent = '重试';
      }
      var path = '/api/summon-history?pool=' + encodeURIComponent(pool) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
      CLOUD.api('GET', path).then(function (r) {
        if (!d.isConnected || req !== ticket) return;
        if (r._code !== 200 || !Array.isArray(r.rows)) return fail(r.error);
        pending = false; cursor = r.next;
        list.insertAdjacentHTML('beforeend', r.rows.map(summonHistoryRow).join(''));
        message.textContent = list.children.length ? '' : (pool ? '这个卡池还没有抽卡记录。' : '还没有抽卡记录。');
        if (cursor) { more.hidden = false; more.textContent = '加载更多'; }
      }, function () { fail(); });
    }
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-history-pool]');
      if (b && b.dataset.historyPool !== pool) {
        pool = b.dataset.historyPool;
        [].forEach.call(d.querySelectorAll('[data-history-pool]'), function (tab) {
          tab.classList.toggle('on', tab === b); tab.setAttribute('aria-pressed', tab === b);
        });
        fetchPage(true);
      } else if (e.target.closest('[data-history-more]')) fetchPage(false);
    });
    fetchPage(true);
  }
  function sumRates(B) {
    var tot = 0; SUMMON.SAINT_POOL.forEach(function (p) { tot += p.w; });
    var nm = function (p) { return p.k === 'rareEss' ? '稀有精灵的精元（' + SUMMON.rareSids().map(function (s) { return SPMAP[s].evo[0].n || SPMAP[s].name; }).join('、') + '，随机一种）' : p.k === 'limIns' ? '当期限定刻印（' + B.ins.map(function (k) { return SUMMON.INS[k].name; }).join('、') + '，随机一种）' : p.exp ? '经验 ×' + fmt(p.exp) : p.energy ? '能量 ×' + fmt(p.energy) : Object.keys(p.items).map(function (k) { return itemName(k) + (p.items[k] > 1 ? ' ×' + p.items[k] : ''); }).join(''); };
    return '<details class="sum-rates"><summary>概率公示</summary><ul><li><b>' + esc(SPMAP[B.up].evo[0].n) + '的精元（当期 UP）：' + Math.round(SUMMON.UP_RATE * 100) + '%</b>；连续 ' + SUMMON.PITY_SOFT + ' 次没出之后，每次 +6%，第 ' + SUMMON.PITY_HARD + ' 次必出</li>' +
      SUMMON.SAINT_POOL.map(function (p) { return '<li>' + esc(nm(p)) + '：' + (p.w * (1 - SUMMON.UP_RATE) / tot * 100).toFixed(1) + '%</li>'; }).join('') + '</ul></details>';
  }
  function fRates() {
    var tot = 0; SUMMON.FRIEND_POOL.forEach(function (p) { tot += p.w; });
    var nm = function (p) { return p.k === 'gem' ? '星球特产 ×' + p.n + '（' + GROW.GX_KEYS.map(itemName).join('、') + '，随机一种）' : p.k === 'monItem' ? '精灵道具（成长果实、迅速成长果实、50学习力合剂、学习力重置胶囊，随机一种）' : p.k === 'normIns' ? '常规刻印（初级 90%、强效 10%）' : p.exp ? '经验 ×' + fmt(p.exp) : Object.keys(p.items).map(function (k) { return itemName(k) + ' ×' + p.items[k]; }).join(''); };
    return '<details class="sum-rates"><summary>概率公示</summary><ul>' + SUMMON.FRIEND_POOL.map(function (p) { return '<li>' + esc(nm(p)) + '：' + (p.w / tot * 100).toFixed(1) + '%</li>'; }).join('') + '</ul></details>';
  }
  /* ---------- 无尽作战（2026-11-02，飞船终端右侧）：规则在 js/engine/endless.js ---------- */
  var EN = ENDLESS, enUi = { d: null, pick: {}, line: [], eqB: null, tab: 'run' };
  var EN_NPC = { vanber: ['Vanber', 'vanber'], threego: ['Threego', 'threego'], bttp: ['Bttp', 'bttp'], cumber: ['Cumber', 'cumber'] };
  function enIt(k, n) { var x = EN.IT[k]; return '<span class="en-it t' + (x ? x.tier : 1) + '" title="' + esc(x ? x.d : '') + '">' + H.itemIcon(k) + '<b>' + esc(x ? x.n : k) + '</b>' + (n > 1 ? '<i>×' + n + '</i>' : '') + '</span>'; }
  function enOpt(o) {
    if (o.k === 'heal') return '<span class="en-ic">❤</span><b>补给</b><small>全员恢复 ' + Math.round(o.n * 100) + '% 最大体力（只对还能战斗的精灵）</small>';
    if (o.k === 'gems') return '<span class="en-ic">💎</span><b>无尽宝石 ×' + o.n + '</b><small>在商店里买东西用</small>';
    var x = EN.IT[o.k]; return H.itemIcon(o.k) + '<b>' + esc(x.n) + '</b><em class="en-tier t' + x.tier + '">' + EN.TIER_NAME[x.tier] + ' · ' + EN.KIND_NAME[x.kind] + '</em><small>' + esc(x.d) + '</small>';
  }
  function enHp(x) { var p = Math.max(0, Math.min(1, x.hpr || 0)); return '<div class="hpbar"><i class="' + (p > 0.5 ? '' : p > 0.2 ? 'mid' : 'low') + '" style="width:' + (p * 100).toFixed(1) + '%"></i></div>'; }
  function enRosCard(x, i, R, mode) {   // mode：'line' 选出战（点了切换选中）/ 'open' 名单（点了打开精灵面板）
    var sp = x.spec, on = mode === 'line' && enUi.line.indexOf(i) >= 0, S0 = SPMAP[x.sid], p = Math.round(Math.max(0, Math.min(1, x.hpr || 0)) * 100);
    return '<div class="en-ros' + (x.dead ? ' dead' : '') + (on ? ' on' : '') + '" data-enr="' + i + '" style="--tc:' + (TYPE_COLOR[S0.types[0]] || '#888') + '"><div class="en-rpic"><img src="' + esc(sp.img) + '" alt="">' + (x.dead ? '<span class="en-stamp">倒下</span>' : '') + '</div>' +
      '<div class="en-rt"><b>' + esc(sp.nick) + '</b><small>LV' + sp.lv + ' · ' + (x.dead ? '已倒下' : p + '%') + '</small>' + enHp(x) +
      '<div class="en-eq">' + [0, 1, 2].map(function (s) { var q = x.eq[s]; return q ? '<span class="en-slot full t' + EN.IT[q].tier + '" title="' + esc(EN.IT[q].n) + '">' + H.itemIcon(q) + '</span>' : '<span class="en-slot"></span>'; }).join('') + '</div></div>' +
      (on ? '<span class="en-ord">' + (enUi.line.indexOf(i) + 1) + '</span>' : '') + '</div>';
  }
  function renderEndless() {
    var E = EN.rec(acc), R = E.run, html = '<div class="crumb"><button type="button" class="btn ghost" id="en-back">‹ 返回空间站</button><b>空间站 · 无尽作战</b></div>';
    if (!R) html += enLobby(E); else html += enRun(R);
    if (enUi.pageHtml !== html || !$('pg-explore').querySelector('.crumb #en-back')) { var w0 = $('en-mapw'), sl = w0 ? w0.scrollLeft : null; $('pg-explore').innerHTML = html; enUi.pageHtml = html; enMapBind(sl); }   // 页面没变就不重画（免得闪）
    enModal(R);
  }
  function enLobby(E) {
    var d = enUi.d && enUi.d <= E.maxD ? enUi.d : E.maxD; enUi.d = d;
    var mons = acc.mons.slice().sort(function (a, b) { return b.lv - a.lv; }), n = Object.keys(enUi.pick).filter(function (u) { return enUi.pick[u] && mon(+u); }).length;
    var diffs = ''; for (var i = 1; i <= EN.D_MAX; i++) diffs += '<button type="button" class="en-d' + (i === d ? ' on' : '') + (i > E.maxD ? ' locked' : '') + '"' + (i > E.maxD ? ' disabled title="通关难度 ' + (i - 1) + ' 后解锁"' : ' data-end="' + i + '"') + '><b>' + (i > E.maxD ? '🔒' : i) + '</b><small>' + (E.clr[i] ? '通关 ' + E.clr[i] + ' 次' : E.best[i] ? '最远 ' + E.best[i] + ' 关' : i > E.maxD ? '未解锁' : '未挑战') + '</small></button>';
    var lvB = EN.lvTop(d);
    return '<section class="en-intro"><h3>无尽作战</h3><p>一次作战有 <b>3 个大关卡</b>，每个大关卡 15 关，最后一关是 BOSS。通关全部 3 个大关卡，解锁下一级难度（共 10 级）。</p>' +
      '<ul><li>开局从你的精灵里挑最多 <b>20 只</b>，练度在开局时固定；每场战斗派最多 5 只。</li><li>体力不会在战斗之间回满（PP 会），倒下的精灵这次作战里不能再上场，装备会脱落回背包。</li>' +
      '<li>每赢一关，选择下一个节点：战斗 / 精英 / 奖励 / 商店 / 碰碰运气。战斗胜利得到无尽宝石，并从奖励里挑选。</li><li>失败回到这个大关卡的起点。随时可以结束作战，按走到的最远进度获得经验和无尽代币。</li></ul></section>' +
      '<h4 class="en-h">选择难度</h4><div class="en-diffs">' + diffs + '</div><p class="hint">难度 ' + d + '：敌人 LV40 ~ ' + (lvB > 100 ? 'LV.??' : 'LV' + lvB) + '，难度越高，敌人的增益和能力越强。开局带 ' + EN.GEM0 + ' 颗无尽宝石。</p>' +
      '<h4 class="en-h">挑选参战精灵 <span class="hint">已选 ' + n + ' / ' + EN.ROSTER_MAX + '</span><button type="button" class="btn ghost" data-enauto="1">按等级自动选</button><button type="button" class="btn ghost" data-enclr="1">清空</button></h4>' +
      '<div class="en-pickgrid">' + mons.map(function (m) { var f = form(m), on = !!enUi.pick[m.u]; return '<button type="button" class="en-pk' + (on ? ' on' : '') + '" data-enpk="' + m.u + '"><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>LV' + m.lv + '</small></button>'; }).join('') + '</div>' +
      '<div class="en-start"><button type="button" class="btn primary big" data-enstart="1"' + (n ? '' : ' disabled') + '>开始作战（难度 ' + d + '）</button></div>' +
      '<h4 class="en-h">无尽代币商店 <span class="hint">' + H.itemIcon('enTok') + ' 无尽代币 ' + fmt(acc.items.enTok || 0) + '</span></h4><div class="shop-grid">' +
      EN.TOK_SHOP.map(function (T) { var I = SUMMON.INS[T.k]; return '<article class="shop-it">' + H.itemIcon(T.k) + '<div class="si-txt"><b>' + esc(I.name) + '</b><p class="hint">限定刻印 · 体力 +25，' + esc(I.fd) + '</p><p class="si-own">持有 ' + (acc.items[T.k] || 0) + '</p></div><div class="si-buy"><span class="si-price">' + H.itemIcon('enTok') + T.price + '</span><button type="button" class="btn primary" data-entok="' + T.k + '"' + ((acc.items.enTok || 0) >= T.price ? '' : ' disabled') + '>兑换</button></div></article>'; }).join('') + '</div>';
  }
  function enRun(R) {   // 页面：顶部信息条 + 大地图（节点内容、精灵、道具都在弹出层里，见 enModal）
    var P = R.pend, pips = '';
    for (var s0 = 0; s0 < EN.STAGES; s0++) pips += '<i class="' + (s0 < R.st ? 'done' : s0 === R.st ? 'on' : '') + '"></i>';
    var nCons = Object.keys(R.cons).reduce(function (n, k) { return n + R.cons[k]; }, 0);
    var hud = '<section class="en-hud"><span class="tape l"></span><span class="tape r"></span><div class="en-hud-l"><span class="en-dbadge"><small>难度</small><b>' + R.d + '</b></span>' +
      '<div class="en-hud-prog"><span class="en-pips" title="大关卡">' + pips + '</span><b>第 ' + (R.st + 1) + ' 大关卡</b><small>第 ' + Math.min(EN.NODES, R.n + 1) + ' / ' + EN.NODES + ' 关</small></div>' +
      '<span class="en-gemc"><i>💎</i><b>' + fmt(R.gems) + '</b><small>无尽宝石</small></span>' +
      (R.vbOn ? '<span class="en-vbc' + (R.vbDone ? ' full' : '') + '"><i>❤</i><b>' + (R.vbDone ? '满' : (R.vb || 0)) + '</b><small>Vanber 好感</small></span>' : '') + '</div>' +
      '<div class="en-hud-r"><button type="button" class="en-hbtn" data-enpanel="ros"><i>🐾</i><span>精灵<small>' + EN.alive(R).length + ' / ' + R.ros.length + '</small></span>' + (R.bag.length ? '<em class="en-badge">' + R.bag.length + '</em>' : '') + '</button>' +
      '<button type="button" class="en-hbtn" data-enpanel="bag"><i>🎒</i><span>道具<small>' + (R.abil.length + nCons + R.bag.length) + ' 件</small></span></button>' +
      '<button type="button" class="en-hbtn quit" data-enquit="1"><i>⏏</i><span>结束<small>结算</small></span></button></div></section>';
    var reopen = R.cur && !P && enUi.hide ? '<div class="en-reopen"><button type="button" class="btn primary big" data-enshow="1">▶ 继续：' + EN.NODE[R.cur.t].n + '</button></div>' : '';
    return hud + (R.map ? enMapHTML(R) : '') + reopen;
  }
  // 弹出层：节点内容（剧情、对战准备、奖励、商店、碰碰运气）和精灵 / 道具面板。返回 { key, html, close }
  function enModalOf(R) {
    var P = R.pend, key = '', html = '', close = false, wide = false;
    if (P && P.t === 'ev') { key = 'ev' + R.st; html = enEvent(R, P); }
    else if (P && P.t === 'pick') { key = 'pick' + R.st + ':' + R.n; html = enPickHTML(R, P); }
    else if (P && P.t === 'shop') { key = 'shop' + R.st + ':' + R.n; html = enShopHTML(R, P); wide = true; }
    else if (P && P.t === 'msg') { key = 'msg' + R.st + ':' + R.n; html = '<section class="en-card en-gam"><div class="en-ch"><span>🎲</span><h3>碰碰运气</h3></div><div class="en-cb"><p class="en-msg">' + esc(P.text) + '</p>' + (P.got ? '<div class="en-gamgot">' + H.itemIcon(P.got) + '<b class="t' + EN.IT[P.got].tier + '">' + esc(EN.IT[P.got].n) + '</b></div>' : '') + '</div><div class="en-cf"><button type="button" class="btn primary big" data-enleave="1">继续前进</button></div></section>'; }
    else if (R.cur && !enUi.hide) { key = 'cur' + R.st + ':' + R.n; html = enPrep(R); wide = true; }
    if (!html && enUi.panel) {
      close = true; wide = true; key = 'p:' + enUi.panel;
      html = enUi.panel === 'mon' ? enMonPanel(R) : enUi.panel === 'bag' ? enBagPanel(R) : enRosPanel(R);
    }
    return { key: key, html: html, close: close, wide: wide };
  }
  function enModal(R) {
    var el = $('en-modal'), M = R ? enModalOf(R) : { html: '' };
    if (!M.html) { if (el) el.remove(); enUi.mKey = null; return; }
    if (!el || enUi.mKey !== M.key) {
      if (el) el.remove();
      el = document.createElement('div'); el.id = 'en-modal'; el.className = 'en-modal';
      el.innerHTML = '<div class="en-mbox"></div>'; document.body.appendChild(el);
      el.addEventListener('click', function (e) { if (e.target === el && enUi.mClose) { enUi.panel = null; renderEndless(); return; } enClick(e); });
      enUi.mKey = M.key; enUi.mHtml = null;
    }
    enUi.mClose = M.close; el.classList.toggle('wide', !!M.wide);
    var box = el.querySelector('.en-mbox');
    if (enUi.mHtml !== M.html) { var sc = box.scrollTop, ls = box.querySelector('.en-blist'), lsc = ls ? ls.scrollTop : 0; box.innerHTML = M.html; box.scrollTop = sc; var ls2 = box.querySelector('.en-blist'); if (ls2) ls2.scrollTop = lsc; enUi.mHtml = M.html; }
    var eo = $('en-order'); if (eo && !eo._sortable) H.sortable(eo, function (keys) { enUi.line = keys.map(Number); renderEndless(); });
  }
  function enModalOff() { var el = $('en-modal'); if (el) el.remove(); enUi.mKey = null; enUi.mHtml = null; }
  function enPickHTML(R, P) {
    var got = P.got.filter(function (g) { return g >= 0; }).length;
    return '<section class="en-card"><div class="en-ch"><span>' + (P.from === 'boss' ? '👑' : P.from === 'reward' ? '🎁' : '🏆') + '</span><h3>' + (P.from === 'boss' ? '击败首领！' : P.from === 'reward' ? '奖励' : '胜利！') + '</h3><em class="en-cnt">' + got + ' / ' + P.need + '</em></div>' +
      '<div class="en-cb"><p class="en-sub">' + (P.from === 'boss' ? '从 4 件传奇道具中选 2 件' : '选择 ' + P.need + ' 项') + '</p><div class="en-opts">' +
      P.opts.map(function (o, k) { var g = P.got.indexOf(k) >= 0, x = EN.IT[o.k]; return '<button type="button" class="en-opt' + (g ? ' got' : '') + (x ? ' t' + x.tier : '') + '"' + (g ? ' disabled' : ' data-enpick="' + k + '"') + '>' + enOpt(o) + (g ? '<span class="en-gotmark">✓ 已选</span>' : '') + '</button>'; }).join('') +
      '</div></div><div class="en-cf"><button type="button" class="btn ghost" data-enskip="1">跳过剩下的</button></div></section>';
  }
  function enShopHTML(R, P) {
    return '<section class="en-card"><div class="en-ch"><span>🛒</span><h3>商店</h3><em class="en-cnt">💎 ' + fmt(R.gems) + '</em></div><div class="en-cb">' +
      (P.vb && !P.chat ? '<div class="en-vbshop"><img src="' + CHARS.vanber_smile + '" alt=""><div><p>Vanber 也在这家商店里！</p><button type="button" class="btn" data-enchat="peek">和 Vanber 聊聊</button></div></div>' : '') + '<div class="en-shop">' +
      P.list.map(function (L, k) { var x = EN.IT[L.k], owned = x && x.kind === 'abil' && R.abil.indexOf(L.k) >= 0; return '<div class="en-sh' + (L.sold ? ' sold' : '') + (x ? ' t' + x.tier : '') + '">' + enOpt(L.k === 'heal' ? { k: 'heal', n: L.n } : L) + '<div class="en-buy"><span>💎 ' + L.price + '</span><button type="button" class="btn primary" data-enbuy="' + k + '"' + (L.sold || owned || R.gems < L.price ? ' disabled' : '') + '>' + (L.sold ? '已售出' : owned ? '已拥有' : '购买') + '</button></div></div>'; }).join('') +
      '</div></div><div class="en-cf"><button type="button" class="btn primary big" data-enleave="1">离开商店</button></div></section>';
  }
  // 精灵名单（点一只打开它的面板，在面板里配置装备）
  function enOrder(R) { return R.ros.map(function (x, i) { return i; }).sort(function (a, b) { return (R.ros[b].spec.lv - R.ros[a].spec.lv) || a - b; }); }   // 名单按等级从高到低（2026-11-03）
  function enRosPanel(R) {
    return '<section class="en-card"><div class="en-ch"><span>🐾</span><h3>参战精灵</h3><em class="en-cnt">存活 ' + EN.alive(R).length + ' / ' + R.ros.length + '</em><button type="button" class="en-x" data-enpanel="" aria-label="关闭">✕</button></div>' +
      '<div class="en-cb"><div class="en-roster">' + enOrder(R).map(function (i) { return enRosCard(R.ros[i], i, R, 'open'); }).join('') + '</div>' + (R.bag.length ? '<p class="en-sub">背包里有 ' + R.bag.length + ' 件装备还没装上。</p>' : '') + '</div></section>';
  }
  function enStats(x) {
    var sp = x.spec, bm = makeMon(sp.id, sp.moves, 1, sp.lv, sp.ev, sp.nat, sp.iv);
    if (typeof SUMMON !== 'undefined' && x.im) SUMMON.insApply(bm, x.im);
    var mul = 1; x.eq.forEach(function (q) { if (q === 'eq_gorgon') mul += 0.3; if (q === 'eq_hp10') mul += 0.1; });
    bm.maxhp = Math.round(bm.maxhp * mul); return bm;
  }
  function enMonPanel(R) {
    var i = enUi.monI | 0, x = R.ros[i]; if (!x) { enUi.panel = 'ros'; return enRosPanel(R); }
    var sp = x.spec, bm = enStats(x), S0 = SPMAP[x.sid], hp = Math.round(bm.maxhp * Math.max(0, Math.min(1, x.hpr || 0)));
    var stats = [['hp', '体力', bm.maxhp], ['atk', '物攻', bm.stats.atk], ['def', '物防', bm.stats.def], ['spa', '特攻', bm.stats.spa], ['spd', '特防', bm.stats.spd], ['spe', '速度', bm.stats.spe]];
    var mx = Math.max.apply(null, stats.slice(1).map(function (q) { return q[2]; }).concat([1]));
    var moves = sp.moves.map(function (n) { var m = M[n]; if (!m) return ''; return '<span class="en-mv" style="--tc:' + (TYPE_COLOR[m.type] || '#888') + '"><b>' + esc(n) + '</b><small>' + m.type + ' · ' + m.cat + (m.power ? ' · ' + m.power : '') + '</small></span>'; }).join('');
    var slots = [0, 1, 2].map(function (s) {
      var q = x.eq[s], I = q && EN.IT[q];
      return q ? '<div class="en-eqs full t' + I.tier + '">' + H.itemIcon(q) + '<div><b>' + esc(I.n) + '</b><small>' + esc(I.d.replace(/^装备：/, '')) + '</small></div><button type="button" class="btn ghost" data-enuq="' + i + '|' + s + '">卸下</button></div>'
        : '<div class="en-eqs empty"><span class="en-eqplus">＋</span><div><b>空装备槽</b><small>' + (x.dead ? '倒下的精灵不能装备' : R.bag.length ? '从下方背包里选一件装上' : '背包里没有装备') + '</small></div></div>';
    }).join('');
    var full = x.eq.length >= 3, bag = R.bag.length ? '<div class="en-eqbag">' + R.bag.map(function (k, b) { var I = EN.IT[k]; return '<div class="en-eqb t' + I.tier + '">' + H.itemIcon(k) + '<div><b>' + esc(I.n) + '</b><small>' + esc(I.d.replace(/^装备：/, '')) + '</small></div><button type="button" class="btn primary" data-enequip="' + b + '|' + i + '"' + (full || x.dead ? ' disabled' : '') + '>装上</button></div>'; }).join('') + '</div>' : '<p class="en-sub">背包里没有闲置的装备。战斗奖励、商店里可以拿到装备。</p>';
    var od = enOrder(R), oi = od.indexOf(i), nav = '<button type="button" class="en-nav" data-enmon="' + od[(oi - 1 + od.length) % od.length] + '" aria-label="上一只">‹</button><button type="button" class="en-nav" data-enmon="' + od[(oi + 1) % od.length] + '" aria-label="下一只">›</button>';
    return '<section class="en-card en-monp"><div class="en-ch"><button type="button" class="en-back" data-enpanel="ros">‹ 名单</button><h3>' + esc(sp.nick) + '</h3><em class="en-cnt">' + (oi + 1) + ' / ' + R.ros.length + '</em>' + nav + '<button type="button" class="en-x" data-enpanel="" aria-label="关闭">✕</button></div>' +
      '<div class="en-cb en-monb"><div class="en-mon-l' + (x.dead ? ' dead' : '') + '"><div class="en-stage" style="--tc:' + (TYPE_COLOR[S0.types[0]] || '#888') + '"><img src="' + esc(sp.img) + '" alt="">' + (x.dead ? '<span class="en-stamp">已倒下</span>' : '') + '</div>' +
        '<div class="en-mon-id"><b>' + esc(sp.nick) + '</b><span>LV' + sp.lv + '</span>' + tchips(S0.types) + '</div>' +
        '<div class="en-hpline"><span>体力</span>' + enHp(x) + '<b>' + hp + ' / ' + bm.maxhp + '</b></div>' +
        '<div class="en-stats">' + stats.slice(1).map(function (q) { return '<span>' + q[1] + '</span><i><em style="width:' + Math.round(q[2] / mx * 100) + '%"></em></i><b>' + q[2] + '</b>'; }).join('') + '</div>' +
        '<h4>技能</h4><div class="en-mvs">' + moves + '</div></div>' +
      '<div class="en-mon-r"><h4>装备 <small>' + x.eq.length + ' / 3</small></h4><div class="en-eqslots">' + slots + '</div><h4>背包里的装备</h4>' + bag + '</div></div></section>';
  }
  // 大地图（2026-11-02，参考杀戮尖塔）：横向，可以拖动；闪烁的节点是现在能走的
  var EN_CX = 116, EN_H = 400;
  function enXY(c, n) { return [60 + c * EN_CX, 34 + n.y * (EN_H - 68)]; }
  function enMapHTML(R) {
    var M = R.map, W = 60 * 2 + (M.cols.length - 1) * EN_CX, lines = '', nodes = '', tr = R.trail || [];
    M.links.forEach(function (L, c) { L.forEach(function (js, i) { js.forEach(function (j) {
      var p = enXY(c, M.cols[c][i]), q = enXY(c + 1, M.cols[c + 1][j]), on = tr[c] === i && tr[c + 1] === j;
      lines += '<line x1="' + p[0] + '" y1="' + p[1] + '" x2="' + q[0] + '" y2="' + q[1] + '" class="' + (on ? 'on' : '') + '"/>';
    }); }); });
    M.cols.forEach(function (col, c) { col.forEach(function (n, i) {
      var p = enXY(c, n), N = EN.NODE[n.t], boss = n.t === 'boss', cls = 'en-mn ' + n.t;
      var canGo = !R.pend && !R.cur && c === R.n && R.next && R.next.indexOf(i) >= 0;
      if (tr[c] === i && c < R.n) cls += ' done'; else if (R.cur && c === R.n && R.pos === i) cls += ' cur'; else if (canGo) cls += ' go'; else if (c < R.n) cls += ' past';
      nodes += '<g class="' + cls + '"' + (canGo ? ' data-engo="' + i + '"' : '') + ' transform="translate(' + p[0] + ',' + p[1] + ')"><title>' + N.n + '</title><circle r="' + (boss ? 34 : 21) + '"/><text dy="' + (boss ? 10 : 7) + '" font-size="' + (boss ? 28 : 19) + '">' + N.ic + '</text></g>';
    }); });
    return '<div class="en-mapw" id="en-mapw"><svg class="en-svg" width="' + W + '" height="' + EN_H + '" viewBox="0 0 ' + W + ' ' + EN_H + '">' + lines + nodes + '</svg></div>' +
      '<div class="en-legend">' + ['battle', 'elite', 'reward', 'shop', 'gamble', 'boss'].map(function (t) { return '<span>' + EN.NODE[t].ic + ' ' + EN.NODE[t].n + '</span>'; }).join('') + '</div>';
  }
  function enMapBind(keep) {
    var w = $('en-mapw'), R = EN.run(acc); if (!w || !R || !R.map) return;
    var col = Math.max(0, Math.min(R.map.cols.length - 1, R.n)), x = 60 + col * EN_CX;
    w.scrollLeft = keep != null && enUi.mapCol === col ? keep : Math.max(0, x - w.clientWidth / 2); enUi.mapCol = col;
    var st = null;
    w.addEventListener('pointerdown', function (e) { st = { x: e.clientX, l: w.scrollLeft, moved: false }; });
    w.addEventListener('pointermove', function (e) { if (!st) return; var dx = e.clientX - st.x; if (Math.abs(dx) > 5) { st.moved = true; w.classList.add('drag'); } if (st.moved) w.scrollLeft = st.l - dx; });
    var end = function () { if (st && st.moved) { enUi.noClick = Date.now(); } st = null; w.classList.remove('drag'); };
    w.addEventListener('pointerup', end); w.addEventListener('pointerleave', end); w.addEventListener('pointercancel', end);
  }
  // 道具面板（2026-11-02 改）：能力 / 消耗品 / 装备三个分页，左边列表，右边介绍；装备可以直接选精灵装上、卸下
  function enBagPanel(R) {
    var tab = enUi.btab || 'abil', list = [];
    if (tab === 'abil') list = R.abil.map(function (k) { return { id: 'a:' + k, k: k }; });
    else if (tab === 'cons') list = Object.keys(R.cons).map(function (k) { return { id: 'c:' + k, k: k, n: R.cons[k] }; });
    else { list = R.bag.map(function (k, b) { return { id: 'b:' + b, k: k, b: b }; }); R.ros.forEach(function (x, ri) { x.eq.forEach(function (k, si) { list.push({ id: 'e:' + ri + ':' + si, k: k, ri: ri, si: si }); }); }); }
    var sel = list.filter(function (x) { return x.id === enUi.bsel; })[0] || list[0];
    var tabs = '<div class="en-btabs">' + [['abil', '能力', R.abil.length], ['cons', '消耗品', Object.keys(R.cons).reduce(function (n, k) { return n + R.cons[k]; }, 0)], ['equip', '装备', R.bag.length + R.ros.reduce(function (n, x) { return n + x.eq.length; }, 0)]].map(function (t) { return '<button type="button" class="en-btab' + (t[0] === tab ? ' on' : '') + '" data-enbtab="' + t[0] + '">' + t[1] + ' <i>' + t[2] + '</i></button>'; }).join('') + '</div>';
    var left = list.length ? list.map(function (x) { var I = EN.IT[x.k]; return '<button type="button" class="en-bl' + (sel && x.id === sel.id ? ' on' : '') + '" data-enbsel="' + x.id + '">' + H.itemIcon(x.k) + '<span><b class="t' + I.tier + '">' + esc(I.n) + '</b><small>' + (x.n > 1 ? '×' + x.n : x.ri != null ? '装备在 ' + esc(R.ros[x.ri].spec.nick) + ' 身上' : x.b != null ? '背包中' : EN.TIER_NAME[I.tier]) + '</small></span></button>'; }).join('') : '<p class="hint">' + ({ abil: '还没有能力。', cons: '没有消耗品。', equip: '没有装备。' })[tab] + '</p>';
    var right = '';
    if (sel) {
      var I = EN.IT[sel.k];
      right = '<div class="en-bd-h">' + H.itemIcon(sel.k) + '<div><b class="t' + I.tier + '">' + esc(I.n) + '</b><small>' + EN.TIER_NAME[I.tier] + ' · ' + EN.KIND_NAME[I.kind] + (sel.n ? ' · 持有 ' + sel.n : '') + '</small></div></div><p class="en-bd-d">' + esc(I.d) + '</p>';
      if (sel.b != null) {
        var ok = R.ros.map(function (x, ri) { return { x: x, ri: ri }; }).filter(function (o) { return !o.x.dead; });
        right += '<h4>装备给</h4><div class="en-eqto">' + ok.map(function (o) { var full = o.x.eq.length >= 3; return '<button type="button" class="en-eqm"' + (full ? ' disabled title="装备槽已满"' : ' data-enequip="' + sel.b + '|' + o.ri + '"') + '><img src="' + esc(o.x.spec.img) + '" alt=""><b>' + esc(o.x.spec.nick) + '</b><small>' + o.x.eq.length + ' / 3</small></button>'; }).join('') + '</div>';
      } else if (sel.ri != null) right += '<p class="hint">装备在 ' + esc(R.ros[sel.ri].spec.nick) + ' 身上。</p><button type="button" class="btn" data-enuq="' + sel.ri + '|' + sel.si + '">卸下</button>';
    }
    return '<section class="en-card en-bag"><div class="en-ch"><span>🎒</span><h3>道具</h3><button type="button" class="en-x" data-enpanel="" aria-label="关闭">✕</button></div><div class="en-cb">' + tabs + '<div class="en-bwrap"><div class="en-blist">' + left + '</div><div class="en-bdet">' + (right || '<p class="hint">选择左边的道具查看介绍。</p>') + '</div></div></div></section>';
  }
  function enPrep(R) {
    var C = R.cur, live = R.ros.map(function (x, i) { return x.dead ? -1 : i; }).filter(function (i) { return i >= 0; });
    enUi.line = enUi.line.filter(function (i) { return live.indexOf(i) >= 0; });
    var ck = R.st + ':' + R.n; if (enUi.lineFor !== ck) { enUi.lineFor = ck; enUi.step = 'pick'; if (!enUi.line.length && R.lastLine) enUi.line = R.lastLine.filter(function (i) { return live.indexOf(i) >= 0; }).slice(0, EN.LINE_MAX); if (!enUi.line.length) enUi.line = live.slice().sort(function (a, b) { return (R.ros[b].hpr || 0) - (R.ros[a].hpr || 0); }).slice(0, EN.LINE_MAX); }
    if (!enUi.line.length) enUi.step = 'pick';
    return '<section class="en-card en-prep ' + C.t + '"><div class="en-ch"><span>' + EN.NODE[C.t].ic + '</span><h3>' + EN.NODE[C.t].n + '</h3><em class="en-cnt">敌人 ' + C.foes.length + ' 只</em><button type="button" class="en-back" data-enhide="1">收起 ▾</button></div><div class="en-cb"><div class="en-foes">' + C.foes.map(function (f) {
      var bt = EN.buffText(f.boss);
      return '<div class="en-foe"><img src="' + esc(f.img) + '" alt=""><div><b>' + esc(f.nick) + '</b><small>' + (f.lv > 100 ? 'LV.??' : 'LV' + f.lv) + (f.maxhp ? ' · 体力 ' + fmt(f.maxhp) : f.hpMul ? ' · 体力 ×' + f.hpMul : '') + '</small>' + tchips(SPMAP[f.id].types) + '<div class="en-buffs">' + (bt.length ? bt.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join('') : '<span class="none">没有增益</span>') + '</div></div></div>';
    }).join('') + '</div>' + (enUi.step === 'order'
      // 第二步：拖动调整出战顺序（2026-11-02）
      ? '<h4>出战顺序 <span class="hint">按住拖动、或点 ‹ › 调整，排在第一个的就是首发</span></h4><ol class="lu-list" id="en-order">' + enUi.line.map(function (i, k) { var x = R.ros[i], n = enUi.line.length;
          return '<li class="lu-card' + (k ? '' : ' lead') + '" data-k="' + i + '"><span class="lu-no">' + (k ? '第 ' + (k + 1) + ' 位' : '首发') + '</span><img src="' + esc(x.spec.img) + '" alt="" draggable="false"><b>' + esc(x.spec.nick) + '</b><small>LV' + x.spec.lv + ' · 体力 ' + Math.round((x.hpr || 0) * 100) + '%</small>' + tchips(SPMAP[x.sid].types) +
            '<span class="tp-btns">' + (k ? '<button type="button" class="btn ghost lu-lead" data-enmv="-1" data-k2="' + i + '" aria-label="往前挪">‹</button><button type="button" class="btn ghost lu-lead" data-enlead="' + i + '">设为首发</button>' : '') + (k < n - 1 ? '<button type="button" class="btn ghost lu-lead" data-enmv="1" data-k2="' + i + '" aria-label="往后挪">›</button>' : '') + '</span></li>'; }).join('') + '</ol>' +
        '</div><div class="en-cf"><button type="button" class="btn ghost" data-enstep="pick">重新选择</button><button type="button" class="btn primary big" data-enfight="1">开战</button></div></section>'
      // 第一步：选出战的精灵
      : '<h4>选择出战的精灵 <span class="hint">已选 ' + enUi.line.length + ' / ' + EN.LINE_MAX + '</span></h4><div class="en-roster">' + enOrder(R).map(function (i) { return enRosCard(R.ros[i], i, R, 'line'); }).join('') + '</div>' +
        '</div><div class="en-cf"><button type="button" class="btn ghost" data-enreset="1"' + (enUi.line.length ? '' : ' disabled') + '>重置</button><button type="button" class="btn primary big" data-enstep="order"' + (enUi.line.length ? '' : ' disabled') + '>确认</button></div></section>');
  }
  function enEvent(R, P) {
    var N = EN_NPC[P.k], img = CHARS[N[1]] || '', body = '', btns = '';
    if (P.k === 'vanber') { var T = EN.VB_TALK[P.i]; body = '<p>在走廊里遇到了 Vanber。</p><p class="en-say">「' + esc(T.q) + '」</p>'; btns = T.o.map(function (o, k) { return '<button type="button" class="btn" data-enev="' + k + '">' + esc(o[0]) + '</button>'; }).join(''); }
    else if (P.k === 'threego') { body = '<p>Threego 拦住了你，眼睛红红的。</p><p class="en-say">「你……有没有点点的消息？' + esc(EN.PLANETS[P.ans].hint) + '你觉得他会在哪？」</p>'; btns = P.two.map(function (pi, k) { return '<button type="button" class="btn" data-enev="' + k + '">' + esc(EN.PLANETS[pi].n) + '</button>'; }).join(''); }
    else if (P.k === 'bttp') { img = CHARS.bttp || img; body = '<p>Bttp 在补给站的长椅上睡得正香，怀里抱着一个鼓鼓的箱子。</p>' + (P.tries ? '<p>已经叫了 ' + P.tries + ' 次' + (P.got.length ? '，得到了 ' + P.got.map(function (k) { return enIt(k); }).join('') : '，他翻了个身……') + '</p>' : ''); btns = '<button type="button" class="btn primary" data-enev="0">尝试叫醒他</button><button type="button" class="btn ghost" data-enev="1">直接开溜</button>'; }
    else { body = '<p>Cumber 通过通讯器联系了你。</p><p class="en-say">「前面的路不好走，我让我的伙伴给你一点祝福吧。选一个。」</p>'; btns = '<button type="button" class="btn" data-enev="0">戈尔贡的祝福</button><button type="button" class="btn" data-enev="1">坎克托斯的祝福</button>'; }
    return '<section class="en-card en-ev"><div class="en-evpic"><img class="en-npc" src="' + img + '" alt=""></div><div class="en-evt"><h3>' + N[0] + '</h3>' + body + '<div class="en-evbtn">' + btns + '</div></div></section>';
  }
  function enEndMsg(e) {
    if (!e) return;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'en-end';
    d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" style="max-width:440px"><span class="step">无尽作战 · 结算</span><h2>' + (e.cleared ? '通关难度 ' + e.d + '！' : '作战结束') + '</h2>' +
      '<p>走到第 ' + e.p + ' 关（完成 ' + e.sc + ' 个大关卡）。</p>' +
      (e.exp > 0 ? '<p class="en-end-reward">累积经验 +' + fmt(e.exp) + '</p>' : '') +
      (e.tok > 0 ? '<p class="en-end-reward">无尽代币 +' + fmt(e.tok) + '</p>' : '') +
      (e.unlock ? '<p class="red en-end-reward">解锁了难度 ' + (e.d + 1) + '！</p>' : '') +
      '<div class="soc-foot"><button type="button" class="btn primary" data-enx="1">好的</button></div></div>';
    document.body.appendChild(d);
    igSeen();
    HSREWARD.reveal(d, '.en-end-reward');
    d.addEventListener('click', function (ev) { if (ev.target === d || ev.target.closest('[data-enx]')) d.remove(); });
  }
  function enTx(op, args, then) { txRun(op, args || {}, function (r) { if (then) then(r); renderEndless(); renderRes && renderRes(); if (r && r.end) enEndMsg(r.end); }); }
  function enFight() {
    var R = EN.run(acc); if (!R || !R.cur) return;
    enModalOff();
    pveRemote('endless', { line: enUi.line.slice() }, { bg: BG.mayar || BG.bridge_p, back: '无尽作战' }, function (e, res) {
      var r = e && e.rep;
      ex.fighting = false; document.body.classList.remove('story-fight');
      ex.view = 'endless'; ex.planet = 'station';
      $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
      renderTop(); syncBattle(); renderEndless(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
      if (r && r.res === 'win') toast('胜利！获得 ' + r.gems + ' 颗无尽宝石' + (r.lost && r.lost.length ? '，有 ' + r.lost.length + ' 只精灵倒下了（装备已回到背包）' : '') + '。');
      else if (r && r.back) toast('作战失败……回到了这个大关卡的起点。');
      else if (res === 'void') toast('这场对战作废了。');
    });
  }
  $('pg-explore').addEventListener('click', function (e) { if (ex.view === 'endless') enClick(e); });
  function enClick(e) {
    var b = e.target.closest('button, [data-enr], [data-engo]'); if (!b || b.disabled) return;
    if (b.dataset.engo != null && enUi.noClick && Date.now() - enUi.noClick < 300) return;   // 刚拖动完地图，不算点击
    var R = EN.run(acc), D = b.dataset;
    if (b.id === 'en-back') { enModalOff(); enUi.panel = null; ex.view = 'sites'; ex.planet = 'station'; renderExplore(); return; }
    if (D.end) { enUi.d = +D.end; renderEndless(); return; }
    if (D.enpk) { var u = +D.enpk; if (enUi.pick[u]) delete enUi.pick[u]; else if (Object.keys(enUi.pick).length < EN.ROSTER_MAX) enUi.pick[u] = 1; else toast('最多选 ' + EN.ROSTER_MAX + ' 只'); renderEndless(); return; }
    if (D.enauto) { enUi.pick = {}; acc.mons.slice().sort(function (a, b2) { return b2.lv - a.lv; }).slice(0, EN.ROSTER_MAX).forEach(function (m) { enUi.pick[m.u] = 1; }); renderEndless(); return; }
    if (D.enclr) { enUi.pick = {}; renderEndless(); return; }
    if (D.enstart) { var us = Object.keys(enUi.pick).map(Number).filter(function (u) { return mon(u); }); enUi.line = []; enUi.eqB = null; enTx('enStart', { d: enUi.d, us: us }); return; }
    if (D.entok) { enTx('enShop', { k: D.entok }, function () { toast('兑换成功：' + SUMMON.INS[D.entok].name); }); return; }
    if (!R) return;
    if (D.enquit) {
      var dd = document.createElement('div'); dd.className = 'soc-dlg';
      dd.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" style="max-width:420px"><span class="step">结束作战</span><h2>现在结束并结算吗？</h2><p>按这次走到的最远进度（第 ' + Math.max(R.prog || 0, EN.prog(R)) + ' 关）发放经验和无尽代币，结束后不能继续。</p><div class="soc-foot"><button type="button" class="btn ghost" data-x="1">再想想</button><button type="button" class="btn primary" data-ok="1">结束作战</button></div></div>';
      document.body.appendChild(dd);
      dd.addEventListener('click', function (ev) { if (ev.target === dd || ev.target.closest('[data-x]')) { dd.remove(); return; } if (ev.target.closest('[data-ok]')) { dd.remove(); enTx('enQuit'); } });
      return;
    }
    if (D.enev != null) { var P0 = R.pend; enTx('enEv', { o: +D.enev }, function (r) {
      if (!r) return;
      if (P0.k === 'vanber') toast('Vanber 好感 +' + r.vb + (r.vbGift ? '。好感满了！Vanber 送了你 500 颗无尽宝石和「' + EN.IT[r.vbGift].n + '」' : ''));
      else if (P0.k === 'threego') toast(r.right ? 'Threego：「真的吗？我也这么觉得！」她塞给你 300 颗无尽宝石。' : 'Threego：「……我觉得不是那里。」她难过地跑开了，大家都有点受伤。');
      else if (P0.k === 'bttp') toast(r.left ? '你悄悄溜走了。' : r.got ? 'Bttp 迷迷糊糊地塞给你「' + EN.IT[r.got].n + '」' + (r.woke ? '，然后彻底醒了，伸着懒腰走开了。' : '，又睡着了。') : 'Bttp 嘟囔了一句「神还在思考」，又睡着了……');
      else if (P0.k === 'cumber') toast('获得「' + EN.IT[r.got].n + '」，已放进装备背包。');
    }); return; }
    if (D.engo != null) { enUi.line = []; enUi.hide = false; enUi.panel = null; enTx('enGo', { i: +D.engo }); return; }
    if (D.enpick != null) { enTx('enPick', { i: +D.enpick }, function (r) { if (r && r.stage) toast('进入第 ' + (r.stage + 1) + ' 个大关卡！'); }); return; }
    if (D.enskip) { enTx('enPick', { skip: 1 }, function (r) { if (r && r.stage) toast('进入第 ' + (r.stage + 1) + ' 个大关卡！'); }); return; }
    if (D.enbuy != null) { enTx('enBuy', { i: +D.enbuy }); return; }
    if (D.enleave) { enTx('enLeave'); return; }
    if (D.enchat) { enVbChat(); return; }
    if (D.enuq) { var q = D.enuq.split('|'); e.stopPropagation(); enUi.bsel = null; enTx('enUneq', { r: +q[0], s: +q[1] }); return; }
    if (D.enfight) { enFight(); return; }
    if (D.enpanel != null) { enUi.panel = D.enpanel || null; renderEndless(); return; }
    if (D.enmon != null) { enUi.monI = +D.enmon; renderEndless(); return; }
    if (D.enbtab) { enUi.btab = D.enbtab; enUi.bsel = null; renderEndless(); return; }
    if (D.enbsel) { enUi.bsel = D.enbsel; renderEndless(); return; }
    if (D.enequip) { var qq = D.enequip.split('|'); enUi.bsel = null; enTx('enEquip', { b: +qq[0], r: +qq[1] }); return; }
    if (D.enreset) { enUi.line = []; renderEndless(); return; }
    if (D.enmv) { var L0 = enUi.line, j0 = L0.indexOf(+D.k2), j1 = j0 + (+D.enmv); if (j0 >= 0 && j1 >= 0 && j1 < L0.length) { L0[j0] = L0[j1]; L0[j1] = +D.k2; } renderEndless(); return; }
    if (D.enlead) { var kk = +D.enlead; enUi.line = [kk].concat(enUi.line.filter(function (x) { return x !== kk; })); renderEndless(); return; }
    if (D.enstep) { enUi.step = D.enstep; renderEndless(); return; }
    if (D.enhide) { enUi.hide = true; renderEndless(); return; }
    if (D.enshow) { enUi.hide = false; renderEndless(); return; }
    if (D.enr != null) {
      var ri = +D.enr, x = R.ros[ri]; if (!x) return;
      if (enUi.panel === 'ros' && (!R.cur || enUi.hide)) { enUi.panel = 'mon'; enUi.monI = ri; renderEndless(); return; }
      if (x.dead) return;
      if (enUi.panel === 'ros' && (!R.cur || enUi.hide)) { enUi.panel = 'mon'; enUi.monI = ri; renderEndless(); return; }
      if (R.cur && !R.pend && enUi.step !== 'order') { var k = enUi.line.indexOf(ri); if (k >= 0) enUi.line.splice(k, 1); else if (enUi.line.length < EN.LINE_MAX) enUi.line.push(ri); else toast('最多派 ' + EN.LINE_MAX + ' 只'); renderEndless(); }
    }
  }
  function enVbChat() {
    txRun('enChat', { peek: 1 }, function (r) {
      var T = EN.VB_SHOP[r.q]; if (!T) return;
      var d = document.createElement('div'); d.className = 'soc-dlg';
      d.innerHTML = '<div class="soc-box en-ev" role="dialog" aria-modal="true" style="max-width:520px"><img class="en-npc" src="' + CHARS.vanber_smile + '" alt=""><div><h3>Vanber</h3><p class="en-say">' + esc(T.q) + '</p><div class="en-evbtn">' + T.o.map(function (o, k) { return '<button type="button" class="btn" data-vbo="' + k + '">' + esc(o[0]) + '</button>'; }).join('') + '</div></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', function (ev) {
        if (ev.target === d) { d.remove(); return; }
        var b = ev.target.closest('[data-vbo]'); if (!b) return; d.remove();
        enTx('enChat', { o: +b.dataset.vbo }, function (r2) { if (r2) toast('Vanber 好感 +' + r2.vb + (r2.vbGift ? '。好感满了！Vanber 送了你 500 颗无尽宝石和「' + EN.IT[r2.vbGift].n + '」' : '')); });
      });
    });
  }
  function renderSummon() {
    var tab = ex.sumTab || 'saint', S = sumRec(), B = SUMMON.banner(Date.now()), I = acc.items, core = I.g_core || 0, fp = I.fPt || 0, tok = I.sumTok || 0, today = ACC.dayStr(Date.now());
    var tabs = '<div class="fparts forge-tabs" role="tablist" aria-label="召唤分类">' + [['saint', '圣晶石召唤'], ['friend', '友情点召唤'], ['shop', '召唤代币商店']].map(function (t) { var on = t[0] === tab; var dt = (t[0] === 'saint' && (S.free | 0) > 0) || (t[0] === 'friend' && S.fsDay !== today); return '<button type="button" role="tab" class="tab' + (on ? ' on' : '') + '" aria-selected="' + on + '" data-sumtab="' + t[0] + '" style="position:relative">' + t[1] + (dt ? '<i class="red-dot" aria-label="有免费召唤"></i>' : '') + '</button>'; }).join('') + '</div>';
    var body = '';
    if (tab === 'saint') {
      var upName = SPMAP[B.up].evo[0].n, left = SUMMON.PITY_HARD - (S.pity || 0), toFree = SUMMON.FREE_EVERY - ((S.n || 0) % SUMMON.FREE_EVERY);
      // 横幅（2026-11-01）：UP 精灵拉近成上半身特写居中，稀有精灵的一阶错落地飘在两边（前后有远近）
      var POS = [['l', 1, 22, 100, -8, 0], ['r', 1, 26, 104, 8, 0], ['l', 15, 4, 62, 10, 1], ['r', 16, 6, 64, -10, 1], ['l', 24, 96, 76, -4, 0], ['r', 25, 98, 74, 5, 0], ['l', 8, 128, 56, 6, 1], ['r', 9, 130, 56, -6, 1]];
      var side = SUMMON.rareSids().map(function (s, i) { var P = POS[i % POS.length]; return '<img class="sb-s' + (P[5] ? ' back' : '') + '" style="' + (P[0] === 'l' ? 'left' : 'right') + ':' + P[1] + '%;top:' + P[2] + 'px;--sz:' + P[3] + 'px;--rot:' + P[4] + 'deg;animation-delay:-' + (i * 0.7).toFixed(1) + 's" src="' + formImg(SPMAP[s], 0) + '" alt="' + esc(SPMAP[s].evo[0].n || SPMAP[s].name) + '">'; }).join('');
      var spark = [[12, 30], [30, 70], [44, 18], [58, 60], [72, 24], [86, 66], [20, 120], [80, 130], [50, 8], [64, 110]].map(function (q, i) { return '<i class="sb-spark" style="left:' + q[0] + '%;top:' + q[1] + 'px;animation-delay:' + (i * 0.37).toFixed(2) + 's"></i>'; }).join('');
      body = '<div class="summon-content"><section class="sum-banner saint"><div class="sb-glow"></div><div class="sb-rays"></div>' + spark + side + '<img class="sb-c" src="' + SPRITES[B.up] + '" alt="' + esc(SPMAP[B.up].name) + '"><div class="sb-band"></div>' +
        '<div class="sb-ins">' + B.ins.map(function (k) { return '<span title="' + esc(SUMMON.INS[k].name) + '">' + H.itemIcon(k) + '</span>'; }).join('') + '</div>' +
        '<div class="sb-txt"><span class="sb-kicker">期间限定 · UP</span><h3>圣晶石召唤</h3><p><b>' + esc(upName) + '</b>（' + esc(SPMAP[B.up].name) + '一系）的精元 ' + Math.round(SUMMON.UP_RATE * 100) + '% · 第 ' + SUMMON.PITY_HARD + ' 次必出</p><p class="sb-sub">每次召唤送 ' + SUMMON.TOK_EACH + ' 召唤代币，抽到 UP 再送 ' + SUMMON.TOK_UP + ' · 每召唤 ' + SUMMON.FREE_EVERY + ' 次送 1 次免费召唤</p></div></section><section class="summon-controls" aria-label="召唤操作">' +
        '<div class="sum-stat"><span>' + H.itemIcon('g_core') + '圣晶石 <b>' + fmt(core) + '</b></span><span>' + H.itemIcon('sumTok') + '召唤代币 <b>' + fmt(tok) + '</b></span><span>距离 UP 保底还有 <b>' + left + '</b> 次（下次 UP 概率 ' + Math.round(SUMMON.upChance(S.pity || 0) * 100) + '%）</span><span>再召唤 <b>' + toFree + '</b> 次送 1 次免费召唤</span></div>' +
        '<div class="sum-btns"><button type="button" class="sum-btn" data-sumgo="saint|1"' + (core >= SUMMON.SAINT_COST ? '' : ' disabled') + '><b>召唤 ×1</b><small>' + H.itemIcon('g_core') + '消耗 圣晶石 ' + SUMMON.SAINT_COST + '</small></button>' +
        '<button type="button" class="sum-btn ten" data-sumgo="saint|10"' + (core >= SUMMON.SAINT_COST * 10 ? '' : ' disabled') + '><b>召唤 ×10</b><small>' + H.itemIcon('g_core') + '消耗 圣晶石 ' + SUMMON.SAINT_COST * 10 + '</small></button>' +
        (S.free > 0 ? '<button type="button" class="sum-btn free" data-sumgo="saint|1|free"><b>免费召唤</b><small>剩余 ' + S.free + ' 次</small></button>' : '') + '</div>' + sumRates(B) + '</section></div>';
    } else if (tab === 'friend') {
      var fUsed = S.fsDay === today;
      body = '<div class="summon-content"><section class="sum-banner friend"><div class="sb-glow"></div><div class="sb-pile">' + ['exp', 'floraJade', 'kbDrop', 'g_sand', 'fruit2', 'ins_atk1'].map(function (k) { return '<span>' + H.itemIcon(k) + '</span>'; }).join('') + '</div>' +
        '<div class="sb-txt"><span class="sb-kicker">常驻</span><h3>友情点召唤</h3><p>经验、地球元素、星球特产、星砂、精灵道具和常规刻印</p><p class="sb-sub">每天第一次十连免费 · 友情点：社交里给好友送经验（每位好友每天一次，双方各 200，自己每天最多 2000）、借好友的助战精灵（双方各 100，每天最多 1000）</p></div></section><section class="summon-controls" aria-label="召唤操作">' +
        '<div class="sum-stat"><span>' + H.itemIcon('fPt') + '友情点 <b>' + fmt(fp) + '</b></span><span>今日免费十连：<b>' + (fUsed ? '已使用' : '可用') + '</b></span></div>' +
        '<div class="sum-btns">' + (fUsed ? '' : '<button type="button" class="sum-btn free" data-sumgo="friend|10|free"><b>免费十连</b><small>每天一次</small></button>') +
        '<button type="button" class="sum-btn" data-sumgo="friend|1"' + (fp >= SUMMON.FRIEND_COST ? '' : ' disabled') + '><b>召唤 ×1</b><small>' + H.itemIcon('fPt') + '消耗 友情点 ' + SUMMON.FRIEND_COST + '</small></button>' +
        '<button type="button" class="sum-btn ten" data-sumgo="friend|10"' + (fp >= SUMMON.FRIEND_COST * 10 ? '' : ' disabled') + '><b>召唤 ×10</b><small>' + H.itemIcon('fPt') + '消耗 友情点 ' + fmt(SUMMON.FRIEND_COST * 10) + '</small></button></div>' + fRates() + '</section></div>';
    } else {
      var pick = B.ins.indexOf(ex.sumIns) >= 0 ? ex.sumIns : B.ins[0];
      var card = function (T, title, desc, extra) {
        var lim = T.month ? T.month - SUMMON.boughtM(acc, T.k, Date.now()) : null, ok = tok >= T.price && (lim == null || lim > 0);
        return '<article class="shop-it"><span class="tape r"></span>' + H.itemIcon(T.item || (T.k === 'core' ? 'g_core' : T.k === 'leaf' ? B.leaf : pick)) + '<div class="si-txt"><b>' + title + '</b><p class="hint">' + desc + '</p>' + (extra || '') + (lim != null ? '<p class="si-own">本月还能兑换 <b>' + lim + '</b> / ' + T.month + ' 次</p>' : '') + '</div>' +
          '<div class="si-buy"><span class="si-price">' + H.itemIcon('sumTok') + T.price + '</span><button type="button" class="btn primary" data-sumbuy="' + T.k + '"' + (ok ? '' : ' disabled') + '>' + (lim === 0 ? '本月已兑完' : tok >= T.price ? '兑换' : '代币不够') + '</button></div></article>';
      };
      var Ts = {}; SUMMON.shop(Date.now()).forEach(function (T) { Ts[T.k] = T; });
      body = '<div class="summon-shop"><div class="sum-stat"><span>' + H.itemIcon('sumTok') + '召唤代币 <b>' + fmt(tok) + '</b></span><span class="hint">圣晶石召唤每次送 ' + SUMMON.TOK_EACH + ' 个，抽到 UP 再送 ' + SUMMON.TOK_UP + ' 个</span></div><div class="shop-grid">' +
        card(Ts.core, '圣晶石 ×1', '每月限 30 次。') +
        card(Ts.leaf, itemName(B.leaf) + ' ×100', esc(shortD(USE_ITEMS[B.leaf]))) +
        (Ts.phLeaf ? card(Ts.phLeaf, itemName('phLeaf') + ' ×100', esc(shortD(USE_ITEMS.phLeaf))) : '') +
        card(Ts.ins, '限定刻印 · 自选一个', '每月限 5 次。选一个当期限定刻印：', '<p class="gxc-row">' + B.ins.map(function (k) { return '<button type="button" class="btn ' + (k === pick ? 'primary' : 'ghost') + ' gx-chip" data-sumins="' + k + '" title="' + esc(SUMMON.insDesc(k)) + '">' + esc(SUMMON.INS[k].name) + '</button>'; }).join('') + '</p><p class="hint">' + esc(SUMMON.insDesc(pick)) + '</p>') + '</div></div>';
    }
    var tools = '<div class="summon-tools"><button type="button" class="btn ghost" data-sumhistory aria-haspopup="dialog">抽卡记录</button>' +
      '<button type="button" class="btn ' + (warmSummonClaimed() ? 'ghost' : 'primary') + '" data-sumgift aria-haspopup="dialog">温暖礼包' +
      (warmSummonClaimed() ? ' <small>已领</small>' : '<i class="red-dot" aria-label="可领取"></i>') + '</button></div>';
    $('pg-explore').innerHTML = '<section class="summon-page" data-summon-tab="' + tab + '"><div class="crumb"><button type="button" class="btn ghost" id="sum-back">‹ 返回飞船终端</button><b>荆楚号 · 召唤</b>' + tools + '</div>' + tabs + body + '</section>';
  }
  $('pg-explore').addEventListener('click', function (e) {
    if (ex.view !== 'summon') return;
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'sum-back') { ex.view = 'sites'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.hasAttribute('data-sumhistory')) { showSummonHistory(b); return; }
    if (b.hasAttribute('data-sumgift')) { showWarmSummonGift(b); return; }
    if (b.dataset.sumtab) { ex.sumTab = b.dataset.sumtab; renderSummon(); return; }
    if (b.dataset.sumgo) { if (b.disabled) return; var q = b.dataset.sumgo.split('|'); doSummon(q[0], +q[1], q[2] === 'free'); return; }
    if (b.dataset.sumins) { ex.sumIns = b.dataset.sumins; renderSummon(); return; }
    if (b.dataset.sumbuy) {
      if (b.disabled) return; var k = b.dataset.sumbuy, B = SUMMON.banner(Date.now()), pk = B.ins.indexOf(ex.sumIns) >= 0 ? ex.sumIns : B.ins[0];
      txRun('sumShop', { k: k, n: 1, ins: pk }, function () { renderRes(); renderSummon(); toast('兑换成功：' + (k === 'core' ? '圣晶石 ×1' : k === 'leaf' ? itemName(B.leaf) + ' ×100' : k === 'phLeaf' ? itemName('phLeaf') + ' ×100' : SUMMON.INS[pk].name) + '，已放入储存箱。'); });
    }
  });
  /* 友情点：服务器记下的友情点（送经验、借助战）和好友送来的经验，定时领取 */
  var fpBusy = false, fpAt = 0;
  function fpClaimCheck(force) {
    if (fpBusy || !ready() || !bsOnline() || ex.fighting || ($('battle') && !$('battle').hidden)) return;
    if (!force && Date.now() - fpAt < 60000) return;
    fpBusy = true; fpAt = Date.now();
    txRun('fpClaim', {}, function (r) {
      fpBusy = false; if (!r.fp && !r.exp) return; renderRes();
      var who = (r.gifts || []).map(function (g) { return g.name || g.user; });
      toast((who.length ? who.slice(0, 3).join('、') + (who.length > 3 ? ' 等' : '') + ' 送给你 ' + fmt(r.exp) + ' 经验！' : '') + '获得 ' + fmt(r.fp) + ' 友情点。');
    }, function () { fpBusy = false; });
  }
  window.HS_FPCLAIM = function () { setTimeout(function () { fpClaimCheck(true); }, 300); };
  setInterval(fpClaimCheck, 5000);
  /* ---------- 助战回报（2026-10-20）：上线时领取离线期间好友借用自己助战的记录，每次 1000 能量 + 1000 经验 ---------- */
  var HELP_RW = GROW.HELP_RW, helpClaimed = false, helpBusy = false;
  function helpClaimCheck() {
    if (ex.baseEdit || helpClaimed || helpBusy || !ready() || !bsOnline() || ex.fighting || ex.view === 'vn' || ($('battle') && !$('battle').hidden) || document.querySelector('.soc-dlg')) return;
    helpBusy = true;
    txRun('help', {}, function (r) {   // 走交易（grow.js）：借用次数由服务器记，奖励由服务器发
      helpBusy = false; helpClaimed = true;
      var U = (r.uses || []).filter(function (x) { return x.n > 0; }); if (!U.length) return;
      var n = r.n; renderRes();
      var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'help-dlg';
      d.innerHTML = '<div class="soc-box side-new" role="dialog" aria-modal="true" aria-label="助战回报"><span class="tape l"></span><span class="tape r"></span><span class="step">助战回报</span><h2>你不在的时候，有好友借用了你的助战精灵！</h2><ul>' +
        U.map(function (x) { return '<li><b>' + esc(x.name || x.user) + '</b><small>借用了 ' + x.n + ' 次</small></li>'; }).join('') +
        '</ul><p class="hint">每次奖励 ' + fmt(HELP_RW.energy) + ' 能量 + ' + fmt(HELP_RW.exp) + ' 累积经验，共获得 <b>能量 ×' + fmt(HELP_RW.energy * n) + '</b>、<b>累积经验 ×' + fmt(HELP_RW.exp * n) + '</b>。</p>' +
        '<div class="soc-foot"><button type="button" class="btn primary" data-helpx="1">收下</button></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-helpx]')) d.remove(); });
    }, function () { helpBusy = false; });
  }
  setInterval(helpClaimCheck, 3000);
  function coreOpen() { return prog('core').done; }
  function openCore() {
    if (!coreOpen()) { toast('先读完宜昌的支线「三峡能源核心」吧。'); return; }
    var M0 = mineRec(), left = MINE.cap - M0.ex, cu = acc.items.m_cu || 0, fe = acc.items.m_fe || 0;
    lzDlg(['欢迎来到三峡能源核心，我是这里的主人日透骨消。荆楚号上的每一度电，都要从这里过。',
      '最近能源有点紧张：芙罗拉星、坎伯兰星的野外藏着「马亚尔煤炭」和「马亚尔铁矿」，挖回来交给我，我按煤炭 ' + MINE.price.m_cu + '、铁矿 ' + MINE.price.m_fe + ' 能量一块跟你换（每天最多换 ' + fmt(MINE.cap) + ' 能量，今天还能换 ' + fmt(Math.max(0, left)) + '）。',
      !drill() ? '不过钻头可不能随便给人。先过我这一关：' + MINE.quiz + ' 道题，答对 ' + MINE.pass + ' 道就算通过，钻头就一直归你。' : drill().dur >= DRILL_MAX ? '你的钻头状态很好（耐久度 ' + DRILL_MAX + ' / ' + DRILL_MAX + '），去星球上找矿点吧。' : '你的钻头耐久度还剩 ' + drill().dur + ' / ' + DRILL_MAX + '。要修的话，答我 ' + REPAIR.n + ' 道题，对 ' + REPAIR.pass + ' 道就给你修满。',
      '你现在有煤炭 ' + cu + ' 块、铁矿 ' + fe + ' 块。'],
      [['离开', null], ['兑换能量', exchangeOre, !(cu || fe) || left <= 0], !drill() ? ['参加钻头考核', function () { startQuiz(false); }] : ['修复钻头', function () { startQuiz(true); }, drill().dur >= DRILL_MAX]]);
  }
  function exchangeOre() {
    var old=$('ore-shop');if(old)old.remove();var d=document.createElement('div');d.className='soc-dlg';d.id='ore-shop';d.innerHTML='<section class="soc-box" role="dialog" aria-modal="true" aria-label="矿石换能量"><h2>矿石换能量</h2><p class="hint">今日还能兑换 '+fmt(Math.max(0,TX.D.MINE_CAP-mineRec().ex))+' 能量</p><div class="shop-grid">'+['m_cu','m_fe'].map(function(k){return '<article class="shop-it">'+H.itemIcon(k)+'<b>能量 ×'+TX.D.MINE_PRICE[k]+'</b><button data-orebuy="'+k+'">兑换</button></article>';}).join('')+'</div><div class="soc-foot"><button class="btn" data-oreclose>关闭</button></div></section>';document.body.appendChild(d);d.addEventListener('click',function(e){if(e.target.closest('[data-oreclose]')||e.target===d)d.remove();});
  }
  var REPAIR = { n: 5, pass: 3, hard: 1 };
  function startQuiz(rp) {   // rp：修复钻头（5 题对 3 题）；否则是领钻头的考核（10 题对 7 题）。抽题、判定都由服务器做（js/engine/world.js）
    var B = xcqBank(); if (!B.length) { toast('题库加载失败，刷新一下再试试。'); return; }
    if ($('quiz-dlg')) return;
    txRun('xcq', { a: 'start', rp: !!rp }, function (r) { runQuiz(rp, r.qs.map(function (k) { return B[k]; })); });
  }
  function runQuiz(rp, Qs) {
    var C = rp ? REPAIR : { n: MINE.quiz, pass: MINE.pass, hard: MINE.hard };
    var i = 0, right = 0, wrong = 0, ans = null, showE = false, WRONG_MAX = 3, answers = [], result = null;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'quiz-dlg'; document.body.appendChild(d);
    var title = rp ? '钻头修复' : '钻头考核';
    function submit(tries) {
      txRun('xcq', { a: 'end', ans: answers }, function (r) { result = r; if (r.pass) checkTitles(); draw(); },
        function (err) { if (err === '' && tries < 10) { setTimeout(function () { submit(tries + 1); }, 300); return; } result = { pass: false, err: err || '没能提交答案' }; draw(); });
    }
    function draw() {
      if (i >= Qs.length || (wrong >= WRONG_MAX && ans === null)) {   // 答完，或者错满 3 道直接结束（先让玩家看完第 3 道错题的答案）
        if (!result) {
          if (result === null) { result = false; submit(0); }
          d.innerHTML = '<div class="soc-box quiz-box" role="dialog" aria-modal="true" aria-label="考核结果"><span class="tape l"></span><span class="tape r"></span><h2>正在核对答案……</h2></div>';
          return;
        }
        var ok = !!result.pass;
        d.innerHTML = '<div class="soc-box quiz-box" role="dialog" aria-modal="true" aria-label="考核结果"><span class="tape l"></span><span class="tape r"></span><h2>' + (ok ? (rp ? '修好了！' : '考核通过！') : '没有通过') + '</h2>' +
          '<p class="quiz-score">答对 <b>' + right + '</b> / ' + Qs.length + (wrong >= WRONG_MAX ? '<small>（错满 ' + WRONG_MAX + ' 道，提前结束）</small>' : '') + '</p><p>' + (ok ? (rp ? '日透骨消：「交给我吧……好了，耐久度修满了。」' : '日透骨消：「不错嘛。这把挖矿钻头以后就归你了，拿好。」') + '<br>去芙罗拉星、坎伯兰星的野外找矿点吧，每处矿点每天能挖一次。' : '日透骨消：「' + (wrong >= WRONG_MAX ? '错了 ' + WRONG_MAX + ' 道，这次就到这儿吧。' : '差一点。') + '要答对 ' + C.pass + ' 道、错不超过 ' + (WRONG_MAX - 1) + ' 道才行，再来一次？」') + '</p>' +
          '<div class="soc-foot">' + (ok ? '<button type="button" class="btn primary" data-qx="1">好的</button>' : '<button type="button" class="btn ghost" data-qx="1">下次再来</button><button type="button" class="btn primary" data-qagain="1">重新答题</button>') + '</div></div>';
        return;
      }
      var q = Qs[i], done = ans !== null, good = done && ans === q.a;
      var fb = !done ? '' : '<div class="quiz-fb ' + (good ? 'ok' : 'bad') + '"><b>' + (good ? '✓ 回答正确！' : '✗ 回答错误，正确答案是 ' + 'ABCD'[q.a]) + '</b>' +
        (!good && q.e ? (showE ? '<p class="quiz-exp">' + esc(q.e) + '</p>' : '<button type="button" class="btn ghost" data-qexp="1">查看解析</button>') : '') + '</div>';
      d.innerHTML = '<div class="soc-box quiz-box" role="dialog" aria-modal="true" aria-label="' + title + '"><span class="tape l"></span><span class="tape r"></span><span class="step">' + title + ' · 第 ' + (i + 1) + ' / ' + Qs.length + ' 题 · 已错 ' + wrong + ' / ' + WRONG_MAX + '</span>' +
        '<div class="quiz-bar"><i style="width:' + ((i + (done ? 1 : 0)) / Qs.length * 100) + '%"></i></div><p class="quiz-q">' + (q.s ? '<em class="quiz-tag">' + esc(q.s) + '</em>' : '') + esc(q.q) + '</p>' + (q.img ? '<img class="quiz-img" src="images/quiz/' + q.img + '" alt="题目图">' : '') +
        '<div class="quiz-opts' + (q.o.join('') ? '' : ' fig') + '">' + q.o.map(function (o, k) { var c = !done ? '' : k === q.a ? ' right' : k === ans ? ' wrong' : ' dim'; return '<button type="button" class="quiz-opt' + c + '" data-qo="' + k + '"' + (done ? ' disabled' : '') + '><b>' + 'ABCD'[k] + '</b><span>' + esc(o) + '</span></button>'; }).join('') + '</div>' + fb +
        '<div class="soc-foot"><button type="button" class="btn ghost" data-qx="1">放弃</button>' + (done ? '<button type="button" class="btn primary" data-qnext="1">' + (i + 1 >= Qs.length || wrong >= WRONG_MAX ? '查看结果' : '下一题') + '</button>' : '') + '</div></div>';
    }
    draw();
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-qx]')) { d.remove(); return; }
      if (e.target.closest('[data-qagain]')) { d.remove(); startQuiz(rp); return; }
      if (e.target.closest('[data-qexp]')) { showE = true; draw(); return; }
      if (e.target.closest('[data-qnext]')) { i++; ans = null; showE = false; draw(); return; }
      var o = e.target.closest('[data-qo]'); if (!o || ans !== null || i >= Qs.length) return;
      ans = +o.dataset.qo; answers[i] = ans; if (ans === Qs[i].a) right++; else wrong++; draw();   // 每答一题立刻显示对错
    });
  }
  function coreLogHTML() {
    var M0 = mineRec();
    return '<article class="log-card rice"><span class="tape l"></span><span class="chip log-tag">新活动</span><h3>三峡能源核心 · 星球采矿</h3>' +
      '<p>荆楚号 · 宜昌的能源核心主人<b>日透骨消</b>需要矿石！</p><ol class="rice-steps"><li>到荆楚号 · <b>宜昌</b>的「三峡能源核心」找日透骨消，通过<b>钻头考核</b>（' + MINE.quiz + ' 题答对 ' + MINE.pass + ' 题），领取<b>挖矿钻头</b>（一直有效）。钻头每挖一次掉 1 点耐久，满耐久能挖 ' + DRILL_MAX + ' 次，用旧了回来答 ' + REPAIR.n + ' 题、对 ' + REPAIR.pass + ' 题就能修满。</li>' +
      '<li>在<b>芙罗拉星</b>、<b>坎伯兰星</b>的野外场景里找到<b>马亚尔煤炭</b>、<b>马亚尔铁矿</b>，点一下等 ' + MINE.sec + ' 秒就能挖到。每处矿点每天挖一次。</li>' +
      '<li>把矿石交给日透骨消换能量：煤炭 ' + MINE.price.m_cu + '、铁矿 ' + MINE.price.m_fe + ' 一块，每天最多换 ' + fmt(MINE.cap) + ' 能量。</li></ol>' +
      '<p class="hint">' + (drill() ? '钻头耐久度 ' + drill().dur + ' / ' + DRILL_MAX : '还没领钻头') + ' · 今天已换能量 ' + fmt(M0.ex) + ' / ' + fmt(MINE.cap) + '</p>' +
      (prog('board').done ? '<button type="button" class="btn primary" data-gocore="1">去三峡能源核心</button>' : '') + '</article>';
  }
  /* ---------- 奇声号角 → 塞米 ----------
   * 塞壬一系不会自然出现。击败赫菲一系掉 3–6 片「赫菲角片」（航行日志每天还能领 12–15 片），60 片在冶炼坊合成「奇声号角」。
   * 在坎伯兰星 · 水面的「冥岛」场景吹响号角，场景里会来一只可以捕捉的塞米；和它进入战斗时号角用掉（没打就离开，号角还在）。 */
  var HORN = PVE.HORN;
  function hornMonIn(F, si) { return F.scenes[si] && F.scenes[si].slots.some(function (sl) { return sl.mon && sl.mon.horn && !sl.mon.out; }); }
  // 白之星的冰块（2026-11-01）：每个场景 1% 概率出现，封着一只亚哆；出战配队里同时有草、火、水系精灵才能化开
  function iceHTML(R, F, si) {
    var sc = F.scenes[si]; if (!sc || !sc.ice) return '';
    return '<button type="button" class="wf-node ice-node" data-iceblk="1" style="left:46%;top:72%"><img src="images/items/ice_ancient.webp" alt=""><span>封着精灵的冰块</span></button>';
  }
  function iceBreak(el) {
    var R = regionById(ex.region), F = R && fields[R.id]; if (!F) return;
    if (!teamHasType(['草', '火', '水'])) { toast('冰块冻得太结实了：出战配队里要同时有草系（提供燃料）、火系（点火）、水系（给冰里的精灵降温）精灵。'); return; }
    if (!srvMode()) { toast('需要用服务器网址打开游戏并登录后才能化开冰块。'); return; }
    var sc = F.scenes[F.scene], box = $('wf-scene'); if (el) el.disabled = true;
    var fx = document.createElement('div'); fx.className = 'ice-melt'; fx.innerHTML = '<img src="images/items/ice_ancient.webp" alt=""><i class="im-fire"></i><i class="im-steam"></i><b>草系精灵铺好燃料，火系精灵点火，水系精灵在一旁给冰里的小精灵降温……</b>';
    if (box) box.appendChild(fx);
    setTimeout(function () {
      sc.ice = false; stopField();
      startWildRemote({ ice: 1 }, { sid: 'wild', lv: 20, bg: sc.bg || null, back: R.name, where: '白之星 · ' + R.name + ' · 冰封深处' });
    }, 1900);
  }
  function hornHTML(R, F, si) {
    var sc = F.scenes[si]; if (!sc || sc.bgKey !== HORN.bg || !(acc.items.m_horn > 0) || hornMonIn(F, si)) return '';
    return '<button type="button" class="wf-bowl put" data-horn="1"><span class="wf-bowl-ic" aria-hidden="true">📯</span><span>吹响奇声号角（' + acc.items.m_horn + '）</span></button>';
  }
  function blowHorn() {
    var R = regionById(ex.region), F = R && fields[R.id]; if (!F) return;
    var sc = F.scenes[F.scene]; if (!sc || sc.bgKey !== HORN.bg || !(acc.items.m_horn > 0) || hornMonIn(F, F.scene)) return;
    var sl = sc.slots.filter(function (x) { return !x.mon; })[0] || sc.slots[0];
    var put = function (force) {
      var m = spawnFieldMon(R, sl, force); m.id = ++F.seq; m.horn = true; m.die = Date.now() + 10 * 60000;   // 来了就待 10 分钟
      sl.mon = m; sl.next = 0;
      toast('呜——奇怪的号角声在冥岛上空回荡……水面下传来细细的歌声，一只塞米游了过来！');
      renderField();
    };
    if (srvMode()) {   // 塞米也由服务器刷
      CLOUD.api('POST', '/api/pve', { op: 'wild', kind: 'horn', rid: R.id, si: F.scene, bg: sc.bgKey }).then(function (r) { if (r && r.ok && r.list.length) put({ srv: r.list[0] }); else toast((r && r.error) || '号角没有吹响，稍后再试。'); }).catch(function () { toast('连不上服务器，号角没有吹响。'); });
      return;
    }
    put({ w: { sid: HORN.sid, lv: [HORN.lv, HORN.lv], rate: HORN.rate, tag: '中等', rare: true, w: 0 }, lv: HORN.lv });
  }
  function hornDrop() { return HORN.drop[0] + Math.floor(Math.random() * (HORN.drop[1] - HORN.drop[0] + 1)); }
  function hornDayGot() { return acc.hornDay === dayNum(Date.now()); }
  function hornLogHTML() {
    var f = form({ sid: HORN.sid, lv: HORN.lv }), got = hornDayGot(), have = acc.items.m_hfhorn || 0;
    return '<article class="log-card rice"><span class="tape l"></span><span class="chip log-tag">新活动</span><h3>冥岛的歌声</h3>' +
      '<div class="pick-row"><div class="pick-art rice-art"><img src="' + f.img + '" alt="' + esc(f.name) + '"></div><div class="pick-txt">' +
      '<p>塞米小得像一颗米粒，平时不会出现在野外。不过听到奇怪的号角声，它就会好奇地游过来……</p>' +
      '<ol class="rice-steps"><li>在<b>庞贝星</b>击败野生的<b>赫菲</b>一系，每只掉落 <b>3–6 片赫菲角片</b>；这里每天还能领 <b>12–15 片</b>。</li>' +
      '<li>到黄石 · <b>冶炼坊</b>，用 <b>60 片赫菲角片</b>合成<b>奇声号角</b>。</li>' +
      '<li>在<b>坎伯兰星 · 水面</b>的「<b>冥岛</b>」吹响号角，会来一只可以捕捉的<b>塞米</b>。和它进入战斗时，号角就会用掉。</li></ol>' +
      '</div></div><p class="hint">你现在有赫菲角片 ' + have + ' 片' + (acc.items.m_horn ? '、奇声号角 ' + acc.items.m_horn + ' 个' : '') + '。塞壬一系的隐藏技能用「不化水滴」解锁。</p>' +
      '<button type="button" class="btn' + (got ? '' : ' primary') + '" data-hornday="1"' + (got ? ' disabled' : '') + '>' + (got ? '今天的赫菲角片已经领过了' : '领取今天的赫菲角片') + '</button></article>';
  }
  function putBowl() {
    var R = regionById(ex.region), F = R && fields[R.id];
    if (!F || RICE.regions.indexOf(R.id) < 0 || acc.riceBowl || !(acc.items.c_bowl > 0)) return;
    txRun('bowl', { rid: R.id, si: F.scene }, function () {   // 服务器结算（js/engine/world.js）
      toast('你在这里放下了一碗香喷喷的米饭。等一等，说不定会有爱吃米饭的精灵闻着味道过来……');
      renderField();
    });
  }
  /* ---------- 旅行精灵叶子喵 ----------
   * 全服共享的时间表（按北京时间每个整点算，所有人算出来都一样，不需要服务器）：每小时在某个区域的某个场景停留连续 20 分钟。
   * 每次出现（按小时编号 h 区分）每人只能挑战 1 次（开战就算，acc.travel = { h }），LV30，不能捕捉。
   * 击败：累积经验 ×3000，50% 掉落叶子喵的叶片（5 片在冶炼坊合成精元，精元在神农架 · 精灵保育仓孵化）。 */
  var TRAVEL = PVE.TRAVEL;
  function thash(h) { var x = (h * 2654435761) >>> 0; x ^= x >>> 13; x = Math.imul(x, 0x5bd1e995) >>> 0; x ^= x >>> 15; return x >>> 0; }
  function fieldBgs(R) {
    var bgs = (R.bgs || []).slice();
    if (R.id === 'salt' && prog('flora7').done) bgs.push('fl_lab');
    return bgs.filter(function (k) { return BG[k]; });
  }
  function sceneCount(R) { if (R.sceneN) return R.sceneN; return Math.max(R.pool ? 2 : 1, fieldBgs(R).length); }
  function travelAt(now) {
    var h = Math.floor(now / 3600000), s = thash(h + 7919), start = h * 3600000 + (s % 41) * 60000;
    var R = regionById(TRAVEL.regions[(s >>> 8) % TRAVEL.regions.length]);
    return { h: h, start: start, end: start + TRAVEL.dur * 60000, rid: R.id, si: (s >>> 16) % sceneCount(R), spot: TRAVEL.spots[(s >>> 20) % TRAVEL.spots.length], active: now >= start && now < start + TRAVEL.dur * 60000 };
  }
  function travelOpen() { return !!acc && prog('travelcat').done; }   // 读完世界任务「旅行猫」后才会出现
  function travelDone(h) { return !!(acc && acc.travel && acc.travel.h === h); }
  function travelHTML(R, si) {
    var t = travelAt(Date.now()); if (!travelOpen() || !t.active || t.rid !== R.id || t.si !== si) return '';   // 切磋过也不会消失，停留满 20 分钟才走
    var f = form({ sid: TRAVEL.sid, lv: TRAVEL.lv }), met = travelDone(t.h);
    return '<button type="button" class="wf-mon wf-travel' + (met ? ' met' : '') + '" data-csid="' + TRAVEL.sid + '" data-cst="' + f.stage + '" data-travel="' + t.h + '" title="旅行精灵 · ' + esc(f.name) + ' LV' + TRAVEL.lv + '" aria-label="和旅行精灵' + esc(f.name) + '对战" style="left:' + t.spot.x + '%;top:' + t.spot.y + '%;z-index:' + t.spot.y + '"><i class="wf-sh" aria-hidden="true"></i><img src="' + f.img + '" alt=""><span class="wf-tag">' + (met ? '旅行精灵 · 已切磋' : '旅行精灵') + '</span></button>';
  }
  /* ---------- 坎伯兰星保卫战（2026-10-31）：每个整点在坎伯兰星随机几个场景出现奥多亚克（时间表在 js/engine/pve.js 的 kbwAt，全服一样） ---------- */
  var KBW = PVE.KBW;
  function kbwOpenC() { return !!acc && prog('kb6').done; }
  function kbwHTML(R, si) {
    if (!kbwOpenC() || R.planet !== 'kamble') return '';
    return PVE.kbwAt(Date.now(), acc).filter(function (q) { return q.rid === R.id && q.si === si; }).map(function (q) {
      var met = PVE.kbwFought(acc, q.h, q.k);
      return '<button type="button" class="wf-mon wf-odo' + (met ? ' met' : '') + '" data-csid="odo" data-cst="' + (SPMAP.odo.evo.length - 1) + '" data-kbw="' + q.k + '" title="' + esc(q.m.n) + ' LV' + q.m.lv + '" aria-label="迎战' + esc(q.m.n) + '" style="left:' + q.spot.x + '%;top:' + q.spot.y + '%;z-index:' + q.spot.y + '"' + (met ? ' disabled' : '') + '><i class="wf-sh" aria-hidden="true"></i><img src="' + SPRITES.odo + '" alt=""><span class="wf-tag">' + (met ? '已交手 · 整点后会有新的' : esc(q.m.n) + ' · LV' + q.m.lv) + '</span></button>';
    }).join('');
  }
  // 剧情要交的东西（剧本 pay.gather）：在对应区域的场景里出现采集点，点一下 +1（交易 story · gather）
  var SG_SPOTS = { m_sj: { x: 18, y: 84 }, m_xml: { x: 64, y: 86 } };
  function storyGatherList(R) {
    var out = [];
    Object.keys(SCRIPT).forEach(function (site) { if (!SITES[site] || prog(site).done || !unlocked(site)) return; (SCRIPT[site] || []).forEach(function (st) {
      if (!st.pay || st.pay.gather !== R.id) return; var pr = prog(site); if (pr.paid && pr.paid[st.pay.id]) return;
      Object.keys(st.pay.items).forEach(function (k) { out.push({ site: site, k: k, need: st.pay.items[k] }); });
    }); });
    return out;
  }
  // 古代神殿是安静的地方：沙姜、小米辣、奥多亚克都不在这个场景出现（2026-10-31）
  function sceneCalm(R, si) { var bgs = (R.bgs || []).filter(function (k) { return BG[k]; }); return si != null && bgs.length && PVE.KBW.calm.indexOf(bgs[si % bgs.length]) >= 0; }
  function storyGatherHTML(R, si) {
    if (sceneCalm(R, si)) return '';
    return storyGatherList(R).map(function (g) {
      var have = acc.items[g.k] || 0, full = have >= g.need, sp = SG_SPOTS[g.k] || { x: 50, y: 84 };
      return '<button type="button" class="wf-node sg-node' + (full ? ' done' : '') + '" data-sgk="' + g.k + '" data-sgsite="' + g.site + '" style="left:' + sp.x + '%;top:' + sp.y + '%"' + (full ? ' disabled' : '') + '>' + H.itemIcon(g.k) + '<span>' + esc(itemName(g.k)) + ' ' + Math.min(have, g.need) + '/' + g.need + '</span></button>';
    }).join('');
  }
  function storyGather(site, k, el) {
    if (el) el.disabled = true;
    txRun('story', { a: 'gather', site: site, k: k }, function (r) {
      toast('采到了' + itemName(k) + '（' + r.n + ' / ' + r.need + '）' + (r.n >= r.need ? '。够了！' : '。'));
      if (storyGatherList(regionById(ex.region) || {}).every(function (g) { return (acc.items[g.k] || 0) >= g.need; })) setTimeout(function () { toast('沙姜和小米辣都采够了！回到坎伯兰星的「剧情」页，把它们交给辰爷吧。'); }, 1600);
      if (page === 'explore' && ex.view === 'field') renderField();
    }, function (err) { toast(err || '没采到。'); if (el) el.disabled = false; });
  }
  function engageOdo(k) {
    if (ex.fighting) return;
    var R = regionById(ex.region), F = R && fields[R.id], q = PVE.kbwAt(Date.now(), acc).filter(function (x) { return x.k === k; })[0];
    if (!F || !q || q.rid !== R.id || q.si !== F.scene || PVE.kbwFought(acc, q.h, q.k)) { toast('奥多亚克已经潜回深海了。'); renderField(); return; }
    if (!srvMode()) { toast('坎伯兰星保卫战是全服任务，需要用服务器网址打开游戏并登录后才能参与。'); return; }
    var sc = F.scenes[F.scene], P = planetOf(R.planet);
    stopField(); startWildRemote({ odo: k }, { sid: 'odo', lv: q.m.lv, bg: sc.bg || null, back: R.name, where: P.name + ' · ' + R.name + ' · 坎伯兰星保卫战' });
  }
  var KW = { data: null, at: 0, busy: false, err: '' };
  function kbwFetch(force) {
    if (!kbwOpenC() || !pwOnline() || KW.busy) return;
    if (!force && KW.data && Date.now() - KW.at < 30000) return;
    KW.busy = true;
    CLOUD.api('GET', '/api/kbwar').then(function (r) { KW.busy = false; if (r._code === 200) kbwApply(r); else { KW.err = r.error || '读取失败'; kbwRedraw(); } }).catch(function () { KW.busy = false; KW.err = '连不上服务器'; kbwRedraw(); });
  }
  function kbwApply(d) { KW.data = d; KW.at = Date.now(); KW.err = ''; if (d.me > 0 && AWD.kbwMilestones(d.total).some(function (m) { return !(acc.kbwM && acc.kbwM[m]); })) deliverMail(true); kbwRedraw(); }
  function kbwRwText(w) { return '累积经验 ×' + fmt(w.exp) + '、能量 ×' + fmt(w.energy) + '、' + Object.keys(w.items).map(function (k) { return itemName(k) + ' ×' + w.items[k]; }).join('、'); }
  function kbwNext(t) { if (t < 5) return 5; if (t < 20) return 20; if (t < 50) return 50; return (Math.floor(t / 25) + 1) * 25; }
  function kbwPrev(t) { if (t < 5) return 0; if (t < 20) return 5; if (t < 50) return 20; return Math.floor(t / 25) * 25; }
  function kbwInner() {
    var me = acc.kbwK | 0, day = acc.kbwd && acc.kbwd.d === bjDay() ? acc.kbwd.n : 0, now = Date.now(), LA = PVE.kbwAt(now, acc), L = LA.filter(function (q) { return !q.p; }), LP = LA.filter(function (q) { return q.p; });
    var where = function (q) { var R = regionById(q.rid), sc = R.bgs && R.bgs[q.si]; return R.name + (sc && BG_NAME[sc] ? ' · ' + BG_NAME[sc] : ''); };
    var head = '<span class="tape l"></span><span class="tape r"></span><span class="chip log-tag pw-tag">全服任务</span><h3>坎伯兰星保卫战</h3>' +
      '<p>一鸟唤醒了海里所有休眠的奥多亚克。每个整点，坎伯兰星的水面、浅水区、深海区里会随机出现 ' + KBW.per + ' 只不同型号的奥多亚克，每只每人每小时可以迎战一次，不能捕捉。每击破一只，你的经验背包 +' + fmt(KBW.exp) + '，全服进度 +1。每人每天最多计入 ' + KBW.cap + ' 次。</p>' +
      '<div class="pt-bar"><i style="width:' + Math.min(100, me / KBW.need * 100) + '%"></i><em>你的击破 ' + Math.min(me, KBW.need) + ' / ' + KBW.need + (me >= KBW.need ? ' · 第十八段已开放' : ' · 击破 ' + KBW.need + ' 只后开放下一段剧情') + '</em></div>' +
      '<p class="hint">这个小时的奥多亚克（还剩 ' + Math.max(1, Math.ceil((L[0].end - now) / 60000)) + ' 分钟）：' + L.map(function (q) { var R = regionById(q.rid), sc = R.bgs && R.bgs[q.si]; return esc(q.m.n) + '（' + R.name + (sc && BG_NAME[sc] ? ' · ' + BG_NAME[sc] : '') + '）' + (PVE.kbwFought(acc, q.h, q.k) ? ' ✓' : ''); }).join('、') + '</p>' +
      (LP.length ? '<p class="hint"><b>先遣奥多亚克</b>（只有你看得到，不会潜回深海，输了可以再打）：' + LP.map(function (q) { return esc(q.m.n) + '（' + where(q) + '）'; }).join('、') + '</p>' : '');
    if (!pwOnline()) return head + '<p class="hint">坎伯兰星保卫战是全服任务，需要用服务器网址打开游戏并登录后才能参与。</p>';
    var d = KW.data; if (!d) return head + '<p class="hint">' + (KW.err ? esc(KW.err) : '正在读取全服进度……') + '</p>';
    var prev = kbwPrev(d.total), next = kbwNext(d.total), pct = Math.min(100, (d.total - prev) / (next - prev) * 100);
    var ms = [5, 20, 50, 75, 100].filter(function (m) { return m > d.total - 50; }).slice(0, 4); if (ms.indexOf(next) < 0) ms = [next, next + 25, next + 50];
    return head + '<div class="pw-big"><b class="pw-num">' + fmt(d.total) + '</b><span>全服已击破</span></div>' +
      '<div class="pw-bar"><i style="width:' + pct.toFixed(1) + '%"></i><em>' + d.total + ' / ' + next + ' · 下一个全服奖励</em></div>' +
      '<ol class="pw-ms">' + ms.map(function (m) { var ok = d.total >= m; return '<li class="' + (ok ? 'ok' : '') + '"><b>' + m + ' 只</b><span>' + kbwRwText(AWD.kbwReward(m)) + '</span><em>' + (ok ? (d.me > 0 ? '已发放' : '已达成') : '未达成') + '</em></li>'; }).join('') + '</ol>' +
      '<p class="hint">全服击破 5、20、50 只，之后每 25 只，所有击破过奥多亚克的船员都会收到一封奖励邮件。</p>' +
      '<div class="pw-me"><span>你的贡献：<b>' + d.me + '</b> 只</span><span>今天：<b>' + Math.max(d.today || 0, day) + '</b> / ' + KBW.cap + '</span><span>参与船员：<b>' + d.players + '</b> 人</span></div>' +
      (d.top.length ? '<ol class="pw-top">' + d.top.map(function (x, i) { return '<li><span class="pw-rk">' + (i + 1) + '</span><span class="pw-nm">' + esc(x.name) + '</span><b>' + x.n + '</b></li>'; }).join('') + '</ol>' : '<p class="hint">还没有船员击破奥多亚克，来做第一个吧。</p>') +
      '<button type="button" class="btn primary" data-fpart="catch">去坎伯兰星探索</button>';
  }
  function kbwCardHTML(where) {
    if (!kbwOpenC()) return '<article class="pt-card pw-card locked"><span class="tape l"></span><span class="chip log-tag pw-tag">全服任务</span><h3>坎伯兰星保卫战</h3><p class="hint">读完主线第十七段「深海基站」后开始。</p></article>';
    setTimeout(function () { kbwFetch(); }, 0);
    return '<article class="log-card wide pw-card" id="kbw-card-' + where + '">' + kbwInner() + '</article>';
  }
  function kbwRedraw() { var map = false; ['task', 'log'].forEach(function (w) { var el = $('kbw-card-' + w); if (el) { if (el.closest('.planet-panel')) map = true; else el.innerHTML = kbwInner(); } }); if (map) renderField(); }
  setInterval(function () { if ($('kbw-card-task') || $('kbw-card-log')) kbwFetch(); }, 30000);
  function fieldBossHTML(R, si, sc) {
    if (sceneCalm(R, si)) return '';
    var BK = Object.keys(BOSSES).filter(function (k) { return BOSSES[k].region === R.id; })[0]; if (!BK) return '';
    var B = BOSSES[BK], open = bossOpen(BK), pos = B.pos || [58, 78];
    if (!bossVisible(BK) || (B.fieldScene && B.fieldScene !== sc.bgKey)) return '';
    return '<button type="button" class="wf-mon wf-boss' + (open ? '' : ' locked') + '" data-csid="' + B.sid + '" data-cst="' + (SPMAP[B.sid].evo.length - 1) + '"' + (open ? ' data-boss="' + BK + '" data-from="field"' : ' disabled') + ' title="BOSS · ' + esc(B.name) + '" style="left:' + pos[0] + '%;top:' + pos[1] + '%;z-index:78"><i class="wf-sh" aria-hidden="true"></i><img src="' + SPRITES[B.sid] + '" alt="' + esc(B.name) + '">' +
      '<span class="wf-tag">' + (open ? 'BOSS · ' + esc(B.name) + '（点击挑战）' : 'BOSS · ' + esc(B.name) + ' · ' + esc(B.lv[0].lockText)) + '</span></button>';
  }
  function engageTravel(h) {
    if (ex.fighting) return;
    var R = regionById(ex.region), F = R && fields[R.id], t = travelAt(Date.now());
    if (!F || t.h !== h || !t.active || t.rid !== R.id || t.si !== F.scene) { toast('叶子喵已经背起行囊，去别的地方旅行了。'); renderField(); return; }
    if (!travelOpen()) return;
    var P = planetOf(R.planet), left = Math.max(1, Math.ceil((t.end - Date.now()) / 60000));
    if (travelDone(h)) {   // 已经切磋过：聊两句，不能再打
      travelDlg(pickOne(TRAVEL_TALK.after).map(function (x) { return x.replace('{left}', left); }), [['再见', null]]);
      return;
    }
    travelDlg(pickOne(TRAVEL_TALK.hello).map(function (x) { return x.replace('{where}', R.name).replace('{planet}', P.name); }), [['下次再说', null], ['开始切磋', function () {
      var t2 = travelAt(Date.now());
      if (t2.h !== h || !t2.active || travelDone(h) || ex.fighting) { toast('叶子喵已经背起行囊，去别的地方旅行了。'); renderField(); return; }
      var sc = F.scenes[F.scene];
      if (srvMode()) { stopField(); startWildRemote({ travel: h }, { sid: TRAVEL.sid, lv: TRAVEL.lv, bg: sc.bg || null, back: R.name, where: P.name + ' · ' + R.name, travel: true }); return; }
      acc.travel = { h: h }; save();
      stopField();
      startWildBattle({ sid: TRAVEL.sid, lv: TRAVEL.lv, rate: 0, noCatch: true, foe: '旅行精灵', bg: sc.bg || null, back: R.name, where: P.name + ' · ' + R.name + ' · 旅行精灵', travel: true });
    }]]);
  }
  // 叶子喵的台词：hello 开战前（{where} 区域、{planet} 星球），win / lose / quit 战斗结束后，after 切磋过之后再点她（{left} 剩余分钟）
  var TRAVEL_TALK = {
    hello: [
      ['{name}！我们又见面啦！', '我刚旅行到{where}，就碰到你了。上次你帮了我，这次我可要拿出真本事了——来切磋一下吧！'],
      ['咦，这不是{name}吗？真巧！', '{planet}的风景好特别，我一路走一路练，已经变强好多了。要不要比划比划？'],
      ['嘿！{name}，这边这边！', '我就知道会在旅行的路上遇见你。别忘了我们说好的——碰到了就要切磋一下！'],
      ['又见面啦，{name}！', '你看，我已经走到{where}了！族里的长辈要是知道，肯定会吓一跳吧。来吧，让我看看你变强了多少！']
    ],
    win: [
      ['好、好厉害……！', '你和你的精灵配合得真好，我输得心服口服。我在这儿再看看风景，过一会儿才出发——下次我一定会赢你的！'],
      ['唔……又输给你了。', '不过我一点都不沮丧哦！跟你切磋，比一个人练习有意思多了。我会在这里再待一阵子，下次见！']
    ],
    lose: [
      ['嘿嘿，这次是我赢啦！', '你的精灵也很努力哦。我会在这里再待一会儿，下次见面，我们再好好比一场！'],
      ['看到了吗？这就是旅行的成果！', '别灰心，你已经很强了。等你再练练，下次说不定就是你赢啦！']
    ],
    quit: [
      ['诶？你要走了吗？', '那下次见面再好好比一场吧！我会在这里再待一会儿。']
    ],
    after: [
      ['今天的切磋就到这里吧！', '我在这儿看看风景，大概再过 {left} 分钟就要出发去下一个地方了。路上碰到我，记得再来找我哦！'],
      ['嗯？还想再比一场吗？', '今天不行啦，我得留点力气赶路。再过 {left} 分钟我就要出发了，下次见！']
    ]
  };
  function pickOne(a) { return a[Math.floor(Math.random() * a.length)]; }
  function travelDlg(lines, btns) {
    var f = form({ sid: TRAVEL.sid, lv: TRAVEL.lv }), d = document.createElement('div'); d.className = 'soc-dlg npc-dlg travel-dlg';
    d.innerHTML = '<div class="soc-box npc-box" role="dialog" aria-modal="true" aria-label="叶子喵"><span class="tape l"></span><span class="tape r"></span>' +
      '<img class="npc-face travel-face" src="' + f.img + '" alt="叶子喵"><div class="npc-say"><span class="step">叶子喵</span>' + lines.map(function (x, i) { return '<p class="' + (i ? 'hint' : 'npc-line') + '">' + esc(fill(x)) + '</p>'; }).join('') +
      '<div class="soc-foot">' + btns.map(function (b, i) { return '<button type="button" class="btn' + (i === btns.length - 1 ? ' primary' : ' ghost') + '" data-tbtn="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-tbtn]');
      if (e.target === d || b) { d.remove(); var fn = b && btns[+b.dataset.tbtn][1]; if (fn) fn(); }
    });
  }
  /* ---------- 通用 NPC 对话框：o = { name, sub, img, face: 'lz'(全身立绘) | 'mon'(精灵), lines, btns: [[文字, 回调]] } ---------- */
  function npcDlg(o) {
    var d = document.createElement('div'); d.className = 'soc-dlg npc-dlg';
    d.innerHTML = '<div class="soc-box npc-box" role="dialog" aria-modal="true" aria-label="' + esc(o.name) + '"><span class="tape l"></span><span class="tape r"></span>' +
      '<img class="npc-face ' + (o.face === 'mon' ? 'travel-face fm-face' : 'lz-face') + '" src="' + o.img + '" alt="' + esc(o.name) + '"><div class="npc-say"><span class="step">' + esc(o.name) + (o.sub ? ' · ' + esc(o.sub) : '') + '</span>' + o.lines.map(function (x, i) { return '<p class="' + (i ? 'hint' : 'npc-line') + '">' + x + '</p>'; }).join('') + '</div>' +
      '<div class="soc-foot">' + o.btns.map(function (b, i) { return '<button type="button" class="btn' + (i === o.btns.length - 1 ? ' primary' : ' ghost') + '" data-npb="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(d);
    function dismiss() {
      d.remove();
      if (o.trigger && o.trigger.isConnected) o.trigger.focus({ preventScroll: true });
    }
    d.addEventListener('click', function (e) { var b = e.target.closest('[data-npb]'); if ((e.target === d && o.close !== false) || b) { dismiss(); var fn = b && o.btns[+b.dataset.npb][1]; if (fn) fn(); } });
    if (o.trigger) {
      d.querySelector('[data-npb]').focus({ preventScroll: true });
      d.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && o.close !== false) { e.stopPropagation(); dismiss(); }
      });
    }
  }
  /* ---------- 深渊实验室的？？？（静默）：到达坎伯兰星 · 深海的「深渊潜底」时 5% 概率遇到，每天最多一次 ---------- */
  var CUMBER = PVE.CUMBER;
  function cumberSay(face, line, btns) { npcDlg({ name: '？？？', img: CHARS[face] || CHARS.cumber, face: 'lz', lines: [line], btns: btns, close: false }); }
  function cumberCheck() {
    if (!ready() || ex.fighting || ex.view !== 'field' || document.querySelector('.soc-dlg')) return;
    var F = fields[ex.region], sc = F && F.scenes[F.scene]; if (!sc || sc.bgKey !== CUMBER.bg) return;
    var day = dayNum(Date.now()); if (acc.cumberDay === day || Math.random() >= CUMBER.chance) return;
    acc.cumberDay = day; save();
    cumberSay('cumber', '……你怎么在这里？', [['……', function () { cumberFight(sc.bg); }]]);
  }
  function cumberFight(bg) {
    if (srvMode()) return pveRemote('cumber', {}, { bg: bg || null, back: '深渊潜底', pre: function () { stopField(); $('pg-explore').hidden = true; } }, function (e, res) {
      var msg = [], r = e && e.rep;
      if (r) { msg = xpMsg(r.xp); dailyHit('pve'); save(); }
      ex.fighting = false; document.body.classList.remove('story-fight');
      $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
      renderTop(); syncBattle(); if (page === 'explore' && ex.view === 'field') renderField();
      if (msg.length) toast(msg.join(''));
      setTimeout(function () {
        if (r && r.res === 'win') cumberSay('cumber_smile', '我们会再见面的。', [['收下', function () { toast('获得' + itemName('m_mcry') + ' ×' + r.cry + '，已放入储存箱。'); }]]);
        else cumberSay('cumber_close', '这不是你该来的地方。', [['……', null]]);
      }, 600);
    });
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var a = CUMBER.team.map(function (x) { return storyMon({ sid: x.sid, lv: x.lv, moves: foeMoves(x.sid, x.lv) }); });
    stopField(); stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: 'cumber', p: team.map(storyMon), a: a, foe: '？？？', bg: bg || null, bgm: 'boss3', items: invCopy(), onItem: useInv, back: '深渊潜底',
      onEnd: function (res, seen, downs) {
        var msg = battleRewards(team, seen, downs); dailyHit('pve'); save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); if (page === 'explore' && ex.view === 'field') renderField();
        if (msg.length) toast(msg.join(''));
        setTimeout(function () {
          if (res === 'win') cumberSay('cumber_smile', '我们会再见面的。', [['收下', function () { earn('cumber', '', { items: { m_mcry: CUMBER.cry } }); save(); toast('获得' + itemName('m_mcry') + ' ×' + CUMBER.cry + '，已放入储存箱。'); }]]);
          else cumberSay('cumber_close', '这不是你该来的地方。', [['……', null]]);
        }, 600);
      } });
  }
  /* ---------- 炙热核心的火月鼠（一次性）：说自己太冷，配队里带 3 只火系精灵来温暖它，它就跟你走（LV18） ---------- */
  var FMNPC = { bg: 'pp_core', need: 3, lv: 18, x: 30, y: 80 };
  function fmFireN() { return (acc.teams[acc.active] || []).map(mon).filter(function (m) { return m && SPMAP[m.sid] && SPMAP[m.sid].types.indexOf('火') >= 0; }).length; }
  function fmNpcHTML(F, si) {
    var sc = F.scenes[si]; if (!sc || sc.bgKey !== FMNPC.bg || acc.fmNpc) return '';
    var f = form({ sid: 'firemouse', lv: FMNPC.lv });
    return '<button type="button" class="wf-mon wf-travel fm-npc" data-csid="firemouse" data-cst="' + f.stage + '" data-fmnpc="1" title="瑟瑟发抖的火月鼠" style="left:' + FMNPC.x + '%;top:' + FMNPC.y + '%;z-index:' + FMNPC.y + '"><i class="wf-sh" aria-hidden="true"></i><img src="' + f.img + '" alt=""><span class="wf-tag">💬 瑟瑟发抖的火月鼠</span></button>';
  }
  function fmSay(lines, btns) { npcDlg({ name: '火月鼠', sub: '炙热核心', img: form({ sid: 'firemouse', lv: FMNPC.lv }).img, face: 'mon', lines: lines, btns: btns }); }
  function fmNpcTalk() {
    if (acc.fmNpc || ex.fighting) return;
    var n = fmFireN();
    if (acc.fmAsk && n >= FMNPC.need) {
      fmSay(['哇……好暖和！' + FMNPC.need + ' 团火围着我，尾巴都不抖了！', '火月鼠在你脚边转了好几圈，把一块亮晶晶的金属碎片塞到你手里。'], [['要不要跟我走？', function () {
        fmSay(['嗯！跟着你，就再也不会冷了吧？我要跟你走！'], [['欢迎加入！', function () {
          txRun('gift', { k: 'fm', id: '1' }, function (res) {   // 走交易（grow.js）
            var g = res.mons[0], m = mon(g.u); renderField();
            toast('火月鼠（LV' + m.lv + '，' + m.nat + '）加入了你！' + (g.added ? '已加入' + tName(acc.active) + '。' : '已收入精灵仓库。'));
          });
        }]]);
      }]]);
      return;
    }
    if (acc.fmAsk) { fmSay(['呜……还是好冷……', '<b>提示：</b>配队里带上 ' + FMNPC.need + ' 只火系精灵再来找它，就能让它暖和起来（现在 ' + n + ' / ' + FMNPC.need + '）。'], [['我再去准备一下', null]]); return; }
    fmSay(['好……好冷……这里明明是炙热核心，可我怎么也暖和不起来……'], [
      ['多喝热水', function () { fmSay(['……谢谢，更冷了。'], [['咳，我还是认真想想办法吧', function () { acc.fmAsk = 1; save(); fmNpcTalk(); }]]); }],
      ['我来想办法', function () { acc.fmAsk = 1; save(); fmNpcTalk(); }]]);
  }
  function regionById(rid) { return PVE.regionById(rid); }
  function stopField() {
    if (fieldTick) { clearInterval(fieldTick); fieldTick = null; }
    if (fieldRefresh) { clearInterval(fieldRefresh); fieldRefresh = null; }
  }
  function fieldViewport(scene) {
    var bg = scene && scene.querySelector('.wf-bg');
    return bg ? { w: scene.clientWidth, h: scene.clientHeight, iw: bg.naturalWidth, ih: bg.naturalHeight, flip: bg.classList.contains('flip') } : null;
  }
  function placeFieldGuests(scene, sc, view) {
    scene.querySelectorAll('.wf-mon:not([data-wfid])').forEach(function (el) {
      var d = el.dataset; if (!d.csid) return;
      if (!d.hx) { d.hx = parseFloat(el.style.left); d.hy = parseFloat(el.style.top); }
      var p = SCENE_MOTION.position(d.csid, +d.cst || 0, sc.bgKey, +d.hx, +d.hy, view);
      el.style.left = p.x + '%'; el.style.top = p.y + '%'; el.style.zIndex = Math.round(p.y); d.locomotion = p.kind;
    });
  }
  function stepFieldMon(m, dt, view) {
    var prev = m.x;
    m.t += m.spd * dt;
    m.x = Math.max(10, Math.min(90, m.hx + Math.cos(m.t) * m.r));
    var p = SCENE_MOTION.position(m.sid, m.stage, m.bgKey, m.x, m.hy + Math.sin(m.t * 0.85) * m.r * 0.5, view);
    m.x = p.x; m.y = p.y; m.locomotion = p.kind;
    if (m.x > prev + 0.02) m.face = 1; else if (m.x < prev - 0.02) m.face = -1;
  }
  function spawnFieldMon(R, slot, force) {
    if (!PVE.sceneWild(R, slot.si, slot.bgKey)) return null;
    var sp;
    if (force && force.srv) sp = force.srv;   // 服务器刷出来的（号角引来的塞米）
    else if (srvMode() && !force) { sp = wqTake(R, slot); if (!sp) return null; }   // 用服务器网址玩时：种类、等级、异色都由服务器掷
    else {
      var hit = force || riceSpawn(R, slot) || rollWild(R.pool, (typeof WILD_SCENE !== 'undefined' && WILD_SCENE[slot.bgKey]) || null), shiny0 = rollShiny(hit.w);
      var corrupt0 = regionFallen(R);
      if (corrupt0) hit = { w: hit.w, lv: 40 + Math.floor(Math.random() * 11), bait: hit.bait };   // 瘴气化后：强制 LV40–50
      sp = { sid: hit.w.sid, lv: hit.lv, rate: hit.w.rate, shiny: shiny0, corrupt: corrupt0, bait: !!hit.bait };
    }
    var shiny = sp.shiny, corrupt = !!sp.corrupt;
    var f = form({ sid: sp.sid, lv: sp.lv, shiny: shiny });
    var img = corrupt ? corruptFieldImg(sp.sid, shiny) : f.img;
    var name = corrupt ? '瘴气' + SPMAP[sp.sid].name : f.name;
    var m = { id: 0, srvId: sp.id || null, sid: sp.sid, lv: sp.lv, rate: sp.rate, shiny: shiny, img: img, name: (shiny && !corrupt ? '异色' : '') + name, bait: !!sp.bait, corrupt: corrupt,
      stage: corrupt ? SPMAP[sp.sid].evo.length - 1 : f.stage || 0, bgKey: slot.bgKey,
      hx: slot.hx, hy: slot.hy, r: slot.r, t: Math.random() * Math.PI * 2, spd: 0.55 + Math.random() * 0.5, x: slot.hx, y: slot.hy, face: 1 };
    stepFieldMon(m, 0);
    return m;
  }
  function corruptFieldImg(sid, shiny) {
    var fx = FORM_FX_SPRITES[sid] || {};
    return (shiny === 2 ? fx.miasmaShiny2 : shiny ? fx.miasmaShiny : fx.miasma) || fx.miasma ||
      (shiny === 2 && SHINY_SPRITES[sid + '_2']) || (shiny && SHINY_SPRITES[sid]) || SPRITES[sid];
  }
  // 服务器刷出来的野生精灵：每个场景一个队列，快用完时再要一批
  var WSQ = {}, WSQB = {};   // 注意：WQ 是世界任务，别重名
  function clearWildQueue(rid) {
    var prefix = rid + ':';
    [WSQ, WSQB].forEach(function (cache) { Object.keys(cache).forEach(function (k) { if (k.indexOf(prefix) === 0) delete cache[k]; }); });
  }
  function wqFill(R, si, bg) {
    var k = R.id + ':' + si; if (WSQB[k]) return;
    var request = WSQB[k] = {}, fallen = regionFallen(R);
    CLOUD.api('POST', '/api/pve', { op: 'wild', rid: R.id, si: si, bg: bg || '', n: 6 }).then(function (r) {
      if (WSQB[k] !== request) return;   // 场景重建后，不接收旧请求晚到的刷怪结果。
      delete WSQB[k];
      if (r && r.ok && regionFallen(R) === fallen) WSQ[k] = (WSQ[k] || []).concat(r.list.filter(function (sp) { return !!sp.corrupt === fallen; }));
    }).catch(function () { if (WSQB[k] === request) delete WSQB[k]; });
  }
  function wqTake(R, slot) {
    var k = R.id + ':' + slot.si, q = WSQ[k], sp = null;
    while (q && q.length && !sp) { var next = q.shift(); if (!!next.corrupt === regionFallen(R)) sp = next; }
    if (!q || q.length < 3) wqFill(R, slot.si, slot.bgKey);
    return sp;
  }
  /* 一个区域有好几个场景（有几张背景就有几个，至少 2 个），左右箭头切换；每个场景各有 4 个精灵位置。
   * 每只精灵各自计时：待一会儿（FIELD_LIFE）就淡出离开，隔一小段时间（FIELD_GAP）再在同一片范围里出现一只新的，互不影响。
   * 采集点：第 i 个放在第 i 个场景里（场景比采集点少时轮着放）。 */
  var FIELD_LIFE = [14000, 32000], FIELD_GAP = [1500, 6000], FIELD_FADE = 600;
  function between(r) { return r[0] + Math.random() * (r[1] - r[0]); }
  function fillSlot(R, F, slot, now, first) {
    var m = spawnFieldMon(R, slot); if (!m) { slot.mon = null; slot.next = now + 1200; return null; }   // 服务器那批还没到：过一会儿再试
    m.id = ++F.seq;
    m.die = now + (first ? Math.random() * FIELD_LIFE[1] + 4000 : between(FIELD_LIFE));   // 刚进来时错开，不会一起走
    slot.mon = m; slot.next = 0; return m;
  }
  function fieldState(rid) {
    var R = regionById(rid); if (!R) return null;   // 没有野外表（R.pool）的区域（盐碱地）也能进，只是没有野生精灵
    var previous = fields[rid], fallen = regionFallen(R), changed = previous && previous.fallen !== fallen;
    var resized = R.id === 'salt' && previous && previous.scenes.length !== sceneCount(R);
    if (changed) clearWildQueue(rid);
    if (changed || resized) delete fields[rid];   // 主线改变环境后同步重建地图、精灵；通关时补上实验室。
    if (!fields[rid]) {
      var bgs = fieldBgs(R), n = sceneCount(R), now = Date.now();
      if (fallen && !R.record) { bgs = bgs.map(floraBg); if (R.id === 'forest') bgs.push('fl_jungle_corrupt'); }   // 瘴气化之后：每个场景换成画了深紫色脉络的 *_mia 版本，丛林再多一张瘴气丛林
      var F = fields[rid] = { seq: previous ? previous.seq : 0, fallen: fallen, scene: previous ? Math.min(previous.scene, n - 1) : Math.floor(Math.random() * n), scenes: [] };
      for (var i = 0; i < n; i++) {
        var sc = { ice: R.id === 'wh_snow' && prog('iceYado').done && Math.random() < 0.01, bgKey: bgs.length ? bgs[i % bgs.length] : '', bg: bgs.length ? BG[bgs[i % bgs.length]] : '', flip: i >= bgs.length && i % 2 === 1, corrupt: fallen && !/_mia$|_corrupt$/.test(bgs[i % bgs.length] || ''), slots: FIELD_SLOTS.map(function (s) { return { hx: s.hx, hy: s.hy, r: s.r, mon: null, next: 0 }; }) };
        sc.slots.forEach(function (sl) { sl.si = i; sl.bgKey = sc.bgKey; if (PVE.sceneWild(R, sl.si, sl.bgKey)) fillSlot(R, F, sl, now, true); });
        F.scenes.push(sc);
      }
    }
    return fields[rid];
  }
  // 不在眼前的场景：按时间补算（离开的离开、该出现的出现）
  function catchUp(R, F, sc, now) {
    sc.slots.forEach(function (sl) {
      if (sl.mon && now >= sl.mon.die + FIELD_FADE) { sl.next = sl.mon.die + FIELD_FADE + between(FIELD_GAP); sl.mon = null; }
      if (!sl.mon && now >= sl.next && PVE.sceneWild(R, sl.si, sl.bgKey)) fillSlot(R, F, sl, now);
    });
  }
  function replaceFieldMon(rid, id) {   // 打完、抓到或逃走：这只离开，过一会儿再补一只
    var F = fields[rid]; if (!F) return;
    F.scenes.forEach(function (sc) { sc.slots.forEach(function (sl) { if (sl.mon && sl.mon.id === id) { sl.mon = null; sl.next = Date.now() + between(FIELD_GAP); } }); });
  }
  function enterField(rid, scene) {
    var R = regionById(rid); if (!R || !planetMapCan(R)) return;
    planetMapEnter(R.planet, rid, scene);
  }
  function fieldMonHTML(m, cls) {
    return '<button type="button" class="wf-mon' + (m.face < 0 ? ' flip' : '') + (cls ? ' ' + cls : '') + '" data-wfid="' + m.id + '" data-locomotion="' + m.locomotion + '" data-csid="' + m.sid + '" data-cst="' + (m.corrupt ? 9 : form({ sid: m.sid, lv: m.lv }).stage || 0) + '" data-cctx="' + (m.corrupt ? 'mia' : 'wild') + '" title="' + esc(m.name) + ' LV' + m.lv + '" aria-label="和' + esc(m.name) + '对战" style="left:' + m.x.toFixed(2) + '%;top:' + m.y.toFixed(2) + '%;z-index:' + Math.round(m.y) + '"><i class="wf-sh" aria-hidden="true"></i><img src="' + m.img + '" alt=""></button>';
  }
  function planetMapCan(R) {
    return !!R && (regionOpen(R) || (R.id === 'salt' && planetOpen(planetOf('flora')) && !prog('flora1').done));
  }
  function planetMapScenes(R) {
    if (fields[R.id]) return fieldState(R.id).scenes;
    var bgs = fieldBgs(R);
    if (regionFallen(R) && !R.record) { bgs = bgs.map(floraBg); if (R.id === 'forest') bgs.push('fl_jungle_corrupt'); }
    var out = []; for (var i = 0; i < sceneCount(R); i++) { var key = bgs.length ? bgs[i % bgs.length] : ''; out.push({ bgKey: key, bg: BG[key] || '', flip: i >= bgs.length && i % 2 === 1, slots: [] }); }
    return out;
  }
  function planetMapField(R) {
    if (regionOpen(R)) return fieldState(R.id);
    if (!PM.preview || PM.preview.rid !== R.id) PM.preview = { rid: R.id, scene: 0, scenes: planetMapScenes(R) };
    return PM.preview;
  }
  function planetSceneOpen(R, index) {
    if (R.id === 'hl_castle') return CHRISTMAS.sceneOpen(acc, index);
    if (R.id === 'hl_wonderland') return index === 0 || HIGHLAND.open(acc);
    return true;
  }
  function htmlImages(html) {
    var template = document.createElement('template'); template.innerHTML = html;
    return Array.from(template.content.querySelectorAll('img[src]'), function (im) { return im.getAttribute('src'); });
  }
  function planetMapImages(P) {
    var srcs = new Set(), add = function (src) { if (src) srcs.add(src); };
    var flora = P.id === 'flora', fallen = flora && floraFallen();
    if (flora && !fallen) add(BG.flora_atlas);
    if (flora && (fallen || prog('flora7').done)) add(BG.flora_atlas_miasma);
    if (P.id === 'kamble') add(BG.kamble_atlas);
    (P.storyIds || P.sites).forEach(function (id) { if (!SITES[id].after || prog(SITES[id].after).done) add(BG[SITES[id].bg]); });
    function monImg(w, corrupt) {
      var variants = [false]; if (w.shiny) variants.push(true); if (w.shiny2) variants.push(2);
      variants.forEach(function (shiny) {
        if (corrupt) { add(corruptFieldImg(w.sid, shiny)); return; }
        for (var lv = w.lv[0]; lv <= w.lv[1]; lv++) add(form({ sid: w.sid, lv: lv, shiny: shiny }).img);
      });
    }
    regionsOf(P.id).filter(planetMapCan).forEach(function (R) {
      var scenes = planetMapScenes(R), F = { scenes: scenes }, open = regionOpen(R);
      scenes.forEach(function (sc, index) {
        // 小地图含已开放区域的预览，即使当前还不能踏入该小场景。
        add(sc.bg);
        if (!open || !planetSceneOpen(R, index)) return;
        htmlImages(fieldSceneObjects(R, F, index)).forEach(add);
        sc.slots.forEach(function (slot) { if (slot.mon) add(slot.mon.img); });
        if (PVE.sceneWild(R, index, sc.bgKey)) {
          (WILD[R.pool] || []).concat(WILD_SCENE[sc.bgKey] || []).forEach(function (w) { monImg(w, regionFallen(R)); });
          if (travelOpen() && TRAVEL.regions.indexOf(R.id) >= 0) monImg({ sid: TRAVEL.sid, lv: [TRAVEL.lv, TRAVEL.lv] }, false);
          if (sc.bgKey === HORN.bg) monImg({ sid: HORN.sid, lv: [HORN.lv, HORN.lv] }, false);
        }
        if (sc.bgKey === CUMBER.bg) [CHARS.cumber, CHARS.cumber_smile, CHARS.cumber_close].forEach(add);
      });
    });
    if (P.id === 'kamble' && kbwOpenC()) add(SPRITES.odo);
    if (P.id === 'white' && prog('iceYado').done) add('images/items/ice_ancient.webp');
    if (P.id === 'helena' && CHRISTMAS.wonderOpen(acc)) add(CHARS.bttp_christmas);
    monImg({ sid: MYSTERY.sid, lv: [MYSTERY.lv, MYSTERY.lv], shiny: MYSTERY.shiny }, false);
    return Array.from(srcs);
  }
  function floraMapHint() { return !(acc.guide && acc.guide.floraMap) && !prog('flora2').done; }
  function planetAtlasOpen() {
    PM.atlasMiasma = ex.region === 'fl_record';
    if (ex.planet !== 'flora' || (acc.guide && acc.guide.floraMap)) return;
    if (!acc.guide) acc.guide = {};
    acc.guide.floraMap = 1; save();
  }
  function planetMapEnter(pid, rid, index, panel, route) {
    if (rid === 'hl_cabin' || rid === 'hl_shop') { index = rid === 'hl_cabin' ? 1 : 2; rid = 'hl_castle'; }
    var P = planetOf(pid); if (!P || !P.wild || !planetOpen(P)) { ex.view = 'planets'; renderExplore(); return; }
    var last = PM.last[pid], R = rid ? regionById(rid) : last && regionById(last.rid);
    if (!R || R.planet !== pid || !planetMapCan(R)) R = regionsOf(pid).filter(planetMapCan)[0];
    if (!R) { ex.view = 'planets'; renderExplore(); return; }
    if (R.id === 'hl_castle' && index != null && !CHRISTMAS.sceneOpen(acc, +index)) { toast(+index === 1 ? '先带上巴洛，去城堡大门敲门' : '先完成Vanber的一项任务'); index = 0; }
    if (R.id === 'hl_wonderland' && index != null && +index > 0 && !HIGHLAND.open(acc)) { toast('击败一次bttp后，点击任意伙伴听完四人对话再前往高地'); index = 0; }
    var scenes = planetMapScenes(R);
    var next = index != null ? Math.max(0, Math.min(scenes.length - 1, Math.floor(+index) || 0)) :
      fields[R.id] ? fields[R.id].scene : last && last.rid === R.id ? last.scene : 0;
    if (!planetSceneOpen(R, next)) next = 0;
    loadDestination('正在前往' + (rid ? planetMapName(scenes[next], R, next) : P.name) + '～', planetMapImages(P), function () {
      ex.planet = pid; ex.region = R.id; ex.view = 'field';
      planetMapField(R).scene = next;
      PM.panel = panel || null; PM.helpers = false; PM.challenge = null; PM.story = route && route.story || null; PM.storyScroll = 0;
      if (PM.panel === 'map') planetAtlasOpen();
      if (page === 'explore') { navSync(); renderField(); } else go('explore');
      setTimeout(bgmScene, 0); setTimeout(cumberCheck, 400);
      if (route && route.after) route.after();
      if (pid === 'helena' && !(route && route.skipSceneIntro)) HSCHRISTMAS.sceneEntered(scenes[next].bgKey);
    });
  }
  function planetMapName(sc, R, i) { return BG_NAME[sc.bgKey] || BG_NAME[(sc.bgKey || '').replace(/_mia$|_corrupt$/, '')] || R.name + ' · 场景 ' + (i + 1); }
  function planetLabHere() {
    var F = fields.salt;
    return ex.view === 'field' && ex.region === 'salt' && prog('flora7').done && F && F.scenes[F.scene].bgKey === 'fl_lab';
  }
  function planetLabScrollOpen() { return planetLabHere() && prog('barrenMys').done; }
  function planetLabObjects(R, lab) {
    if (R.id !== 'salt' || !prog('flora7').done) return '';
    return '<button type="button" class="planet-lab-door' + (lab ? ' lab-return' : '') + '" data-lab-scene="' + (lab ? '0' : '1') + '"><span aria-hidden="true">' + (lab ? '↩' : '🚪') + '</span><b>' + (lab ? '返回盐碱地' : '地下实验室') + '</b></button>' +
      (lab && prog('barrenMys').done ? '<button type="button" class="planet-scroll-pin" data-map-panel="scroll" aria-haspopup="dialog" aria-label="查看实验室卷轴"><span aria-hidden="true">📜</span><b>卷轴</b></button>' : '');
  }
  function planetLabReport() {
    return '<article class="planet-lab-report" aria-label="剧情中的实验报告">' + (SCRIPT.barrenMys || []).filter(function (step) { return step.labReport; }).map(function (step) { return '<p' + (step.labReport === 'signature' ? ' class="report-signature"' : '') + '>' + esc(step.t) + '</p>'; }).join('') + '</article>';
  }
  function planetStoryPanel(P) {
    var ids = P.storyIds || P.sites || [], id = PM.story;
    if (!id || ids.indexOf(id) < 0) return storyTabs(ids, null, true).html(P.storyEmpty);
    var source = document.createElement('div'); source.innerHTML = storyTabs([id]).listOf([id]);
    var card = source.querySelector('.site');
    if (!card) { PM.story = null; return storyTabs(ids, null, true).html(P.storyEmpty); }
    card.classList.add('planet-story-detail');
    var img = card.querySelector('.site-img'), title = card.querySelector('h3');
    if (title) title.textContent = SITES[id].chapter;
    var location = card.querySelector('.sc-tag'); if (location) location.textContent = SITES[id].name;
    if (img && title) title.insertAdjacentElement('afterend', img);
    card.querySelectorAll('[data-go]').forEach(function (button) { if (button.textContent === '进入') button.textContent = '开始剧情'; });
    if (!unlocked(id)) { var blocked = document.createElement('button'); blocked.type = 'button'; blocked.className = 'btn primary'; blocked.disabled = true; blocked.textContent = '开始剧情'; blocked.title = '完成剧情任务后开放'; card.querySelector('.site-act').appendChild(blocked); }
    return '<button type="button" class="btn ghost planet-story-back" data-map-story-back="1">‹ 返回剧情列表</button>' + source.innerHTML;
  }
  function planetStoryBack() {
    var id = PM.story; PM.story = null; renderField();
    var host = $('pg-explore'), body = host.querySelector('.planet-panel-story .planet-panel-body'), trigger = host.querySelector('[data-map-story="' + id + '"]');
    if (body) body.scrollTop = PM.storyScroll;
    if (trigger) trigger.focus({ preventScroll: true });
  }
  var FLORA_ATLAS_PINS = [
    ['grass', 1, 16, 20], ['grass', 0, 15, 36], ['grass', 2, 27, 86],
    ['forest', 0, 24, 55], ['forest', 1, 44, 39], ['forest', 2, 49, 66], ['forest', 3, 65, 22],
    ['salt', 0, 84, 47], ['salt', 1, 76, 63]
  ];
  var FLORA_RECORD_PINS = [['fl_record', 0, 15, 36, '瘴气草甸'], ['fl_record', 1, 44, 39, '瘴气丛林']];
  var KAMBLE_ATLAS_PINS = [
    ['kb_surf', 0, 14, 13], ['kb_surf', 1, 38, 22], ['kb_surf', 2, 62, 22], ['kb_surf', 3, 86, 21],
    ['kb_sea', 0, 32, 40], ['kb_sea', 1, 69, 49],
    ['kb_deep', 0, 22, 84], ['kb_deep', 1, 52, 88], ['kb_deep', 2, 84, 80]
  ];
  function hasPlanetAtlas(id) { return id === 'flora' || id === 'kamble'; }
  function planetAtlasHTML(P) {
    var flora = P.id === 'flora', fallen = flora && floraFallen(), vortex = flora && prog('flora7').done;
    var miasma = fallen || (vortex && PM.atlasMiasma);
    var pins = flora ? miasma && !fallen ? FLORA_RECORD_PINS : FLORA_ATLAS_PINS : KAMBLE_ATLAS_PINS;
    var art = flora ? miasma ? 'flora_atlas_miasma' : 'flora_atlas' : 'kamble_atlas';
    var current = PM.last[P.id], scenes = {};
    var markers = pins.map(function (pin) {
      var R = regionById(pin[0]), index = pin[1];
      var sc = (scenes[R.id] || (scenes[R.id] = planetMapScenes(R)))[index];
      if (!sc) return '';   // 地下实验室随剧情追加到盐碱地。
      var on = current && current.rid === R.id && current.scene === index;
      var locked = !planetMapCan(R);
      var name = pin[4] || planetMapName(sc, R, index);
      var title = '完成主线后开放';
      return '<button type="button" class="planet-atlas-pin" data-atlas-site="' + R.id + ':' + index + '" data-map-rid="' + R.id + '" data-map-scene="' + index + '"' +
        (locked ? ' disabled title="' + title + '"' : on ? ' aria-current="location"' : '') + ' aria-label="' + esc(locked ? name + ' · ' + title : '传送到' + name) +
        '" style="--pin-x:' + pin[2] + '%;--pin-y:' + pin[3] + '%"><i aria-hidden="true"></i><b>' + esc(name) + '</b></button>';
    }).join('');
    var controls = !flora ? '<div class="planet-atlas-depth" aria-hidden="true"><span>水面</span><span>浅水区</span><span>深海区</span></div>' :
      (miasma || vortex ? '<span class="planet-atlas-layer">' + (miasma ? '瘴气污染' : '原貌') + '</span>' : '') +
      (vortex ? '<button type="button" class="planet-atlas-vortex" data-map-vortex style="--pin-x:87%;--pin-y:17%" aria-pressed="' + miasma + '"><i aria-hidden="true"></i><b>' + (miasma ? '返回原貌' : '瘴气漩涡') + '</b></button>' : '');
    var alt = flora ? (miasma ? '紫色瘴气从盐碱地蔓延到丛林和草甸湖畔' : '草甸和湖泊环绕丛林，红枫林边接着白色盐碱地') :
      '水面有灯桥和喷出水柱的冰岛，浅水区有船影和鱼群，深海可见村落遗址、发光管道、信号塔和基站';
    return '<div class="planet-atlas-fit"><div class="planet-atlas' + (miasma ? ' atlas-miasma' : '') + '"><img src="' + BG[art] + '" alt="' + alt + '">' + controls + markers + '</div></div>';
  }
  function planetMiniMap(P) {
    if (hasPlanetAtlas(P.id)) return planetAtlasHTML(P);
    var F = planetMapField(regionById(ex.region));
    return regionsOf(P.id).filter(function (R) { return !R.record || regionOpen(R); }).map(function (R) {
      var open = planetMapCan(R);
      return '<section class="planet-mini-region"><h3>' + esc(R.name) + (open ? '' : ' <small>未开放</small>') + '</h3><div class="planet-mini-grid">' + planetMapScenes(R).map(function (sc, i) {
        var on = ex.region === R.id && F.scene === i, sceneOpen = open && (R.id !== 'hl_castle' || CHRISTMAS.sceneOpen(acc, i)) && (R.id !== 'hl_wonderland' || i === 0 || HIGHLAND.open(acc));
        return '<button type="button" class="planet-mini-scene' + (on ? ' on' : '') + '" data-map-rid="' + R.id + '" data-map-scene="' + i + '" aria-pressed="' + on + '"' + (sceneOpen ? '' : ' disabled title="' + (R.planet === 'helena' ? R.id === 'hl_wonderland' ? i > 0 ? '击败bttp后点击任意伙伴，听完四人对话' : '接通杂货铺角落的管道后开放' : i === 1 ? '带上巴洛，尝试敲开城堡大门' : '完成Vanber的一项任务后开放' : '读完降临芙罗拉后开放') + '"') + '><span class="planet-mini-image">' + (sc.bg ? '<img src="' + sc.bg + '" alt="">' : '') + '</span><b>' + esc(planetMapName(sc, R, i)) + '</b><small>' + (on ? '当前位置' : sceneOpen ? '点击传送' : R.planet === 'helena' ? R.id === 'hl_wonderland' ? i > 0 ? '先点击任意伙伴听完四人对话' : '先接通杂货铺的管道' : i === 1 ? '先敲开城堡大门' : '先完成Vanber的一项任务' : '未开放') + '</small></button>';
      }).join('') + '</div></section>';
    }).join('') || '<p>暂时没有可以前往的区域。</p>';
  }
  function planetChallengeSource(P) {
    var source = document.createElement('div'); source.innerHTML = CHAL[P.id] ? chalPage(P.id, true) : '<p class="hint">这颗星球暂时没有关卡。</p>';
    return source;
  }
  function planetChallengePanel(source) {
    var chain = source.querySelector('.ch-chain'); if (!chain) return source.innerHTML;
    chain.querySelectorAll('[data-chal]').forEach(function (button) {
      button.dataset.mapChal = button.dataset.chal; button.removeAttribute('data-chal'); button.disabled = false; button.setAttribute('aria-haspopup', 'dialog');
    });
    return '<div class="planet-challenge-home"><div class="planet-challenge-tools"><button type="button" class="btn" data-map-challenge="stars" aria-haspopup="dialog">★ 星级目标</button><button type="button" class="btn" data-map-challenge="progress" aria-haspopup="dialog">全服进度</button></div>' + chain.outerHTML + '</div>';
  }
  function planetChallengeDialog(P, source) {
    if (!PM.challenge) return '';
    var view = PM.challenge, title = { stars: '星级目标', progress: '全服进度', level: '挑战关卡' }[view], html = '';
    if (view === 'level') {
      var detail = source.querySelector('.ch-detail'); if (!detail) return '';
      if (!chalLevelOpen(P.id, ex.chal)) detail.querySelector('.ch-dh').insertAdjacentHTML('afterend', '<p class="hint">此关尚未开放，通过前一关后即可挑战。</p>');
      html = detail.outerHTML;
    } else if (view === 'stars') {
      var total = source.querySelector('.ch-head .hint'), mile = source.querySelector('.ch-mile');
      html = (total ? '<p class="hint">' + esc(total.textContent) + '</p>' : '') + (mile ? mile.outerHTML : '');
    } else { var board = source.querySelector('.cb-card'); html = board ? board.outerHTML : '<p class="hint">暂无全服进度。</p>'; }
    return '<div class="soc-dlg planet-challenge-dialog" data-challenge-view="' + view + '" data-challenge-index="' + ex.chal + '"><section class="soc-box planet-panel-box" role="dialog" aria-modal="true" aria-label="' + title + '"' + (PM.helpers ? ' inert aria-hidden="true"' : '') + '><header><h2>' + title + '</h2><button type="button" class="btn ghost" data-map-challenge-close="1">关闭</button></header><div class="planet-panel-body" data-map-scroll-key="challenge:' + view + (view === 'level' ? ':' + ex.chal : '') + '">' + html + '</div></section></div>';
  }
  function planetChallengeClose() { PM.helpers = false; PM.challenge = null; renderField(); }
  function planetHelperDialog() {
    if (!PM.helpers || PM.panel !== 'challenge' || PM.challenge !== 'level' || !helperOk()) return '';
    var T = chalTeam(), ready = T.own.length > 0 && chalLevelOpen(chalP(), ex.chal);
    return '<div class="soc-dlg planet-helper-dialog"><section class="soc-box planet-panel-box" role="dialog" aria-modal="true" aria-label="选择助战精灵"><header><h2><span class="prep-phone-step">第 1 步 · </span>选择助战精灵</h2><button type="button" class="btn ghost" data-map-helper-close="1">关闭</button></header><div class="planet-panel-body planet-helper-body" data-map-scroll-key="helper"><p class="hint prep-help-rule">可借用 1 只助战精灵，占用 1 个出战位置。</p>' +
      prepHelpers(helperList(), T.helper, 'data-chhelp') + '</div><footer class="soc-foot prep-phone-action"><button type="button" class="btn primary" data-map-helper-next' + (ready ? '' : ' disabled') + '>下一步</button></footer></section></div>';
  }
  function planetMapPanel(P) {
    if (!PM.panel) return '';
    var kind = PM.panel, title = { story: '剧情', challenge: '关卡', task: '星球任务', map: '小地图', scroll: '实验室卷轴' }[kind], html;
    var challenge = kind === 'challenge' ? planetChallengeSource(P) : null;
    if (challenge && !challenge.querySelector('.ch-chain')) { PM.challenge = null; PM.helpers = false; }
    if (kind === 'scroll' && !planetLabScrollOpen()) { PM.panel = null; return ''; }
    if (kind === 'map') html = planetMiniMap(P);
    else if (kind === 'story') html = planetStoryPanel(P);
    else if (kind === 'challenge') html = planetChallengePanel(challenge);
    else if (kind === 'scroll') html = planetLabReport();
    else {
      var source = document.createElement('div'); source.innerHTML = planetTasks(P.id);
      source.querySelectorAll('[data-golog]').forEach(function (el) { el.removeAttribute('data-golog'); });
      if (P.id === 'flora') source.querySelectorAll('[data-fpart="catch"]').forEach(function (el) {
        el.removeAttribute('data-fpart');
        el.dataset.mapPanel = 'map';
        el.textContent = '打开小地图';
      });
      html = source.innerHTML;
    }
    var atlas = kind === 'map' && hasPlanetAtlas(P.id) ? ' planet-panel-atlas' : '';
    var hint = '';
    if (kind === 'map' && P.id === 'flora') {
      if (!prog('flora1').done) hint = '当前位置在盐碱地。关上小地图，点场景里的「降临芙罗拉」继续。';
      else if (acc.guide && acc.guide.coach) hint = '选择草甸或丛林的地点，即可前往捕捉野生精灵。';
    }
    return '<div class="soc-dlg planet-panel" data-map-dialog="' + kind + '"><section class="soc-box planet-panel-box planet-panel-' + kind + atlas + '" role="dialog" aria-modal="true" aria-label="' + esc(P.name + ' · ' + title) + '"' + (PM.helpers || (kind === 'challenge' && PM.challenge) ? ' inert aria-hidden="true"' : '') + '><header><h2>' + esc(P.name + ' · ' + title) + '</h2><button type="button" class="btn ghost" data-map-close="1">关闭</button></header>' + (hint ? '<p class="planet-atlas-guide">' + hint + '</p>' : '') + '<div class="planet-panel-body">' + html + '</div></section>' + (challenge ? planetChallengeDialog(P, challenge) : '') + planetHelperDialog() + '</div>';
  }
  function planetMapRender(html) {
    var host = $('pg-explore'), old = host.querySelector('.planet-panel'), active = document.activeElement;
    var inPanel = old && old.contains(active), id = inPanel && active.id;
    var attr = inPanel && [].find.call(active.attributes, function (a) { return a.name.indexOf('data-') === 0; });
    var kind = old && old.dataset.mapDialog, hadHelper = old && old.querySelector('.planet-helper-dialog'), hadChallenge = old && old.querySelector('.planet-challenge-dialog');
    var scroll = {}; if (old) old.querySelectorAll('.planet-panel-body').forEach(function (el) { scroll[el.dataset.mapScrollKey || 'root'] = el.scrollTop; });
    host.innerHTML = html;
    var panel = host.querySelector('.planet-panel');
    if (panel) {
      var scope = panel.querySelector('.planet-helper-dialog') || panel.querySelector('.planet-challenge-dialog') || panel;
      if (kind === panel.dataset.mapDialog) panel.querySelectorAll('.planet-panel-body').forEach(function (el) { el.scrollTop = scroll[el.dataset.mapScrollKey || 'root'] || 0; });
      var focus = id ? $(id) : attr ? [].find.call(scope.querySelectorAll('[' + attr.name + ']'), function (el) { return el.getAttribute(attr.name) === attr.value; }) : null;
      if (hadChallenge && !PM.challenge) focus = panel.querySelector(hadChallenge.dataset.challengeView === 'level' ? '[data-map-chal="' + hadChallenge.dataset.challengeIndex + '"]' : '[data-map-challenge="' + hadChallenge.dataset.challengeView + '"]');
      else if (hadHelper && !PM.helpers) focus = panel.querySelector('[data-map-helper]');
      if (focus && !focus.disabled) focus.focus({ preventScroll: true });
      else if (!old || inPanel) scope.querySelector('header button').focus({ preventScroll: true });
    } else if (old) { var trigger = host.querySelector('[data-map-panel="' + old.dataset.mapDialog + '"]'); if (trigger) trigger.focus({ preventScroll: true }); }
  }
  $('pg-explore').addEventListener('keydown', function (e) {
    var panel = $('pg-explore').querySelector('.planet-helper-dialog') || $('pg-explore').querySelector('.planet-challenge-dialog') || $('pg-explore').querySelector('.planet-panel');
    if (!panel || !panel.contains(e.target)) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (PM.panel === 'story' && PM.story) { planetStoryBack(); return; } if (PM.helpers) PM.helpers = false; else if (PM.panel === 'challenge' && PM.challenge) { planetChallengeClose(); return; } else PM.panel = null; renderField(); return; }
    if (e.key !== 'Tab') return;
    var controls = [].filter.call(panel.querySelectorAll('button,input,select,a[href]'), function (el) { return !el.disabled && !el.closest('[inert]') && el.getClientRects().length; });
    var first = controls[0], last = controls[controls.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  function christmasNpcHTML(sc) {
    if (sc.bgKey === 'hl_castle') return '<button type="button" class="xmas-door planet-story-pin" data-xmas-door style="left:45%;top:67%"><span aria-hidden="true">🚪</span><b>城堡大门</b></button>';
    var who = sc.bgKey === 'hl_cabin' ? 'vanber' : sc.bgKey === 'hl_shop' ? 'threego' : '';
    if (!who) return HSCHRISTMAS.sceneObjects(sc.bgKey);
    return HSCHRISTMAS.sceneObjects(sc.bgKey) + '<button type="button" class="xmas-scene-npc" data-xmas-open="' + (who === 'vanber' ? 'gifts' : 'shop') + '" style="left:' + (who === 'vanber' ? 65 : 70) + '%;top:90%" aria-label="' + (who === 'vanber' ? 'Vanber的圣诞礼物' : 'Threego的苏格兰杂货铺') + '"><img src="' + CHARS[who + '_christmas'] + '" alt="戴着圣诞帽的' + (who === 'vanber' ? 'Vanber' : 'Threego') + '"><span>' + (who === 'vanber' ? 'Vanber · 圣诞任务' : 'Threego · 兑换道具') + '</span>' + (who === 'vanber' && CHRISTMAS.claimable(acc,Date.now()) ? '<i class="red-dot" aria-label="圣诞任务奖励可领取"></i>' : '') + '</button>';
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-xmas-open]'); if (b && !ex.fighting) goChristmas(b.dataset.xmasOpen); });
  function fieldSceneObjects(R, F, index) {
    var sc = F.scenes[index], lab = sc.bgKey === 'fl_lab';
    var resources = lab ? '' : gatherNodesHTML(R.id, index, F.scenes.length) + jadeHTML(R.id, index) + riceBowlHTML(R, index) + oreHTML(R, F, index) + hornHTML(R, F, index) + iceHTML(R, F, index) + storyGatherHTML(R, index);
    return christmasNpcHTML(sc) + (resources ? '<div class="planet-map-resources" role="group" aria-label="场景物品">' + resources + '</div>' : '') +
      (lab ? '' : travelHTML(R, index) + kbwHTML(R, index) + fmNpcHTML(F, index)) + fieldBossHTML(R, index, sc) + planetLabObjects(R, lab);
  }
  function renderField() {
    if (ex.region === 'hl_cabin' || ex.region === 'hl_shop') { var oldScene = ex.region === 'hl_cabin' ? 1 : 2; ex.region = 'hl_castle'; fieldState(ex.region).scene = oldScene; }
    var R = regionById(ex.region);
    if (!R || !planetMapCan(R)) { ex.view = 'sites'; renderExplore(); return; }
    var F = planetMapField(R); if (R.id === 'hl_castle' && !CHRISTMAS.sceneOpen(acc, F.scene) || R.id === 'hl_wonderland' && F.scene > 0 && !HIGHLAND.open(acc)) F.scene = 0;
    var open = regionOpen(R), P = planetOf(R.planet), sc = F.scenes[F.scene], n = F.scenes.length;
    ex.planet = R.planet; PM.last[P.id] = { rid: R.id, scene: F.scene };
    if (open) catchUp(R, F, sc, Date.now());
    var bg = sc.bg ? '<img class="wf-bg' + (sc.flip ? ' flip' : '') + '" src="' + sc.bg + '" alt="">' : '<div class="wf-ph">' + regionArt(R.id) + '</div>';
    var mons = open ? sc.slots.filter(function (sl) { return sl.mon; }).map(function (sl) { return fieldMonHTML(sl.mon); }).join('') : '';
    var nav = '<button type="button" class="wf-arrow l" data-wfnav="-1" aria-label="上一个小场景"' + (n > 1 ? '' : ' disabled') + '>‹</button><button type="button" class="wf-arrow r" data-wfnav="1" aria-label="下一个小场景"' + (n > 1 ? '' : ' disabled') + '>›</button><span class="wf-dots" aria-label="小场景 ' + (F.scene + 1) + ' / ' + n + '">' + F.scenes.map(function (x, i) { return '<i class="' + (i === F.scene ? 'on' : '') + '"></i>'; }).join('') + '</span>';
    var objects = open ? fieldSceneObjects(R, F, F.scene) : '<button type="button" class="planet-story-pin" data-map-panel="story"><span aria-hidden="true">📖</span><b>降临芙罗拉</b></button>';
    var mapHint = P.id === 'flora' && floraMapHint() && !(acc.guide && acc.guide.coach) && !PM.panel;
    planetMapRender('<div class="planet-map-page"><div class="planet-map-stage"><div class="wf-scene' + (sc.corrupt ? ' miasma-bg' : '') + '" id="wf-scene" data-environment="' + SCENE_MOTION.kind('', 0, sc.bgKey) + '">' + bg + mons + objects + nav + '</div><header class="planet-map-heading"><button type="button" class="btn ghost" data-map-exit="1" aria-label="返回星图">‹</button><div><small>' + esc(P.name + ' · ' + R.name) + '</small><h2>' + esc(planetMapName(sc, R, F.scene)) + '</h2></div></header><nav class="planet-map-tools" aria-label="星球功能">' + [['story','📖','剧情'],['challenge','⚔','关卡'],['task','📜','星球任务'],['map','🗺','小地图']].map(function (t) { return '<button type="button" data-map-panel="' + t[0] + '" aria-haspopup="dialog"' + (mapHint && t[0] === 'map' ? ' aria-describedby="flora-map-guide"' : '') + '><span aria-hidden="true">' + t[1] + '</span><b>' + t[2] + '</b></button>'; }).join('') + (mapHint ? '<p id="flora-map-guide" class="planet-map-guide">打开小地图，看看' + (open ? '附近有哪些地方可以去。' : '着陆舱落在了哪里。') + '</p>' : '') + '</nav></div></div>' + planetMapPanel(P));
    if (open) startFieldMove(); else stopField();
  }
  function startFieldMove() {
    stopField();
    var last = Date.now();
    fieldTick = setInterval(function () {
      if (page !== 'explore' || ex.view !== 'field' || ex.fighting) { stopField(); return; }
      var scene = $('wf-scene'); if (!scene) { stopField(); return; }
      var F = fields[ex.region], R = regionById(ex.region); if (!F || !R) return;
      var sc = F.scenes[F.scene], view = fieldViewport(scene), now = Date.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      placeFieldGuests(scene, sc, view);
      sc.slots.forEach(function (sl) {
        var m = sl.mon;
        if (!m) {   // 空位：时间到了就出现一只新的（淡入）
          if (PVE.sceneWild(R, sl.si, sl.bgKey) && now >= sl.next) { var nm_ = fillSlot(R, F, sl, now); if (nm_) scene.insertAdjacentHTML('beforeend', fieldMonHTML(nm_, 'wf-in')); }
          return;
        }
        var el = scene.querySelector('[data-wfid="' + m.id + '"]');
        if (now >= m.die && !m.out) { m.out = now; if (el) el.classList.add('wf-out'); }   // 待够了：淡出
        if (m.out && now - m.out >= FIELD_FADE) { if (el) el.remove(); sl.mon = null; sl.next = now + between(FIELD_GAP); return; }
        stepFieldMon(m, dt, view);
        if (!el) return;
        el.style.left = m.x.toFixed(2) + '%';
        el.style.top = m.y.toFixed(2) + '%';
        el.style.zIndex = String(Math.round(m.y));
        el.dataset.locomotion = m.locomotion;
        el.classList.toggle('flip', m.face < 0);
      });
    }, 40);
  }
  function fieldNav(d) {
    var R = regionById(ex.region), F = R && planetMapField(R); if (!F || ex.fighting) return;
    var n = F.scenes.length, next = (F.scene + d + n) % n;
    if (R.id === 'hl_castle' && !CHRISTMAS.sceneOpen(acc, next)) { toast(next === 1 ? '先带上巴洛，去城堡大门敲门' : '先完成Vanber的一项任务'); return; }
    if (R.id === 'hl_wonderland' && next > 0 && !HIGHLAND.open(acc)) { toast('击败一次bttp后，点击任意一位伙伴听完四人对话'); return; }
    enterField(R.id, next);
  }
  function engageField(id) {
    if (ex.fighting) return;
    var R = regionById(ex.region), F = R && fields[R.id]; if (!F || !regionOpen(R)) return;
    var sc = F.scenes[F.scene], m = null; sc.slots.forEach(function (sl) { if (sl.mon && sl.mon.id === id) m = sl.mon; }); if (!m || m.out) return;
    var P = planetOf(R.planet);
    var o = { sid: m.sid, lv: m.lv, rate: m.rate, shiny: shinyV(m.shiny), bg: sc.bg || null, back: R.name, where: P.name + ' · ' + R.name, fieldId: m.id, fieldRid: R.id, bait: !!m.bait, flora: R.planet === 'flora' };
    if (srvMode()) { if (!m.srvId) return; stopField(); return startWildRemote({ id: m.srvId }, o); }   // 由服务器开打：瘴气、手下留情、号角都由服务器判断
    if (m.horn && acc.items.m_horn > 0) { acc.items.m_horn--; save(); o.where += ' · 号角引来的塞米'; }   // 进入战斗：号角用掉
    if (m.corrupt) { o.corrupt = true; o.miasma = 10; o.noCatch = true; o.foe = '瘴气侵蚀的狂暴精灵'; o.where += ' · 瘴气异变'; }
    else if (R.planet === 'flora' && purgeActive() && Math.random() < PURGE.chance) { o.taint = true; o.miasma = 5; o.noCatch = true; o.foe = '被瘴气污染的野生精灵'; o.where += ' · 瘴气精灵'; }
    if (R.planet === 'flora' && spareActive() && !m.corrupt) { o.spare = true; o.where += ' · 手下留情'; }
    stopField();
    startWildBattle(o);
  }
  function rollWild(pool, extra) {   // extra：只在这个场景出现的精灵（WILD_SCENE），和区域表合在一起抽
    var P = extra ? WILD[pool].concat(extra) : WILD[pool], tot = P.reduce(function (a, w) { return a + w.w; }, 0), r = Math.random() * tot, w = P[0];
    for (var i = 0; i < P.length; i++) { r -= P[i].w; if (r < 0) { w = P[i]; break; } }
    return { w: w, lv: w.lv[0] + Math.floor(Math.random() * (w.lv[1] - w.lv[0] + 1)) };
  }
  // 主线任务「引出猎杀者」（读完第六段后开始）：芙罗拉星丛林、草甸的野生精灵不会倒下，体力剩 1 点就逃走，算「假装击败」
  var SPARE_N = 5;
  function spareN() { return (acc && acc.story && acc.story.flora2 && acc.story.flora2.spare) || 0; }
  function spareActive() { return prog('flora2').done && spareN() < SPARE_N; }
  // 第十段「瘴气之源」读完后：芙罗拉星整体瘴气化，野外精灵强制变成瘴气异变的最高阶段（见 spawnFieldMon），bgm 也随之切换
  function floraFallen() { return prog('flora6').done && !prog('flora7').done; }   // 2026-10-24：读完第十一段后芙罗拉星恢复
  function regionFallen(R) { return !!(R && R.planet === 'flora' && (R.record || floraFallen())); }   // 「瘴气污染的记录」一直是瘴气化的样子   // 2026-10-17 第八段拆成三段后，改为读完第十段才瘴气化
  // 瘴气化之后，芙罗拉星的背景换成画了瘴气脉络的版本（有 *_mia 图的才换）
  function floraBg(k) { return k && floraFallen() && BG[k + '_mia'] ? k + '_mia' : k; }
  // 对战背景：传入背景键。F.bg 可以写成 'fl_salt' 这样的键，统一在这里换成图片地址
  function fightBg(k) { return BG[k] || null; }
  function regionOpen(R) { if (R.planet === 'helena') return PVE.regionOpen(acc, R); if (R.record) return prog('flora7').done; return R.planet === 'flora' ? prog('flora1').done : planetOpen(planetOf(R.planet)); }
  function fightChristmasKnight(slot, id) {
    if (ex.fighting || pveBusy || !CHRISTMAS.knightOpen(acc)) return;
    planetMapEnter('helena', 'hl_wonderland', 0, null, { after: function () { startChristmasKnight(slot, id); }, skipSceneIntro: true });
  }
  function startChristmasKnight(slot, id) {
    var args = { slot: slot, id: id };
    function finish(rep, res) {
      bossBack('field', renderField); save(); renderRes();
      if (rep) { var msg = xpMsg(rep.xp); if (rep.candy) msg.unshift('获得拐杖糖 ×' + rep.candy + '，新的召唤精灵已出现。'); if (rep.candy && !HIGHLAND.open(acc)) msg.push('点击屋前任意一位伙伴，听听OCT、Unicorn、May和Ace一起给出的建议。'); if (msg.length) toast(msg.join('')); }
      if (res === 'void') toast('这场对战作废了，可以重新挑战');
    }
    if (srvMode()) { pveRemote('christmasKnight', args, { bg: BG.hl_wonderland, back: '圣诞仙境' }, function (e,res) { finish(e && e.rep,res); }); return; }
    var mode = PVE.MODES.christmasKnight, st = mode.start(acc,args,{now:Date.now(),rand:Math.random});
    if (st.err) { toast(st.err); return; }
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle(); $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    HSBATTLE.start({kind:'christmasKnight',p:st.p,a:st.a,foe:st.opt.foe,diff:st.opt.diff,bgm:st.opt.bgm,bg:BG.hl_wonderland,back:'圣诞仙境',items:invCopy(),onItem:useInv,onEnd:function (res,seen,downs,quit) {
      finish(mode.end(acc,st.ctx,{res:res,seen:seen,downs:downs,quit:quit},{now:Date.now(),rand:Math.random}),res);
    }});
  }
  function fightHighland() {
    if (ex.fighting || pveBusy || !HIGHLAND.open(acc)) return;
    HSACC.goHighland(startHighland);
  }
  function startHighland() {
    function finish(rep) {
      bossBack('field', renderField); save(); renderRes();
      HSCHRISTMAS.highlandResult(rep);
    }
    if (srvMode()) { pveRemote('highland', {}, { bg: BG.hl_highland, back: '格伦高地' }, function (e) { finish(e && e.rep); }); return; }
    var mode = PVE.MODES.highland, st = mode.start(acc, {}, { now: Date.now(), rand: Math.random });
    if (st.err) { toast(st.err); return; }
    var S = newBattle(st.p, st.a); Object.keys(st.S).forEach(function (k) { S[k] = st.S[k]; }); S.noLimit = true; S.items = invCopy(); S.story = { foe: st.opt.foe, diff: st.opt.diff, back: '格伦高地' };
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle(); $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    HSBATTLE.start({ kind: 'highland', rewardPanel: false, S: S, p: st.p, a: st.a, foe: st.opt.foe, bg: BG.hl_highland, bgm: st.opt.bgm, back: '格伦高地', onItem: useInv, onEnd: function (res, seen, downs, quit, endS) {
      finish(mode.end(acc, st.ctx, { res: res, quit: quit, S: endS || S }, { now: Date.now() }));
    } });
  }
  // 服务器结算的野外对战。args：{ id } 服务器刷出来的那只 / { travel } 旅行精灵；o：显示用的资料
  function startWildRemote(args, o) {
    var ui = { bg: o.bg, back: o.back, where: o.where,
      fail: function () {   // 没开成（比如服务器刚更新过，刷出来的精灵都作废了）：换一批，回到场景
        WSQ = {}; if (o.fieldRid) replaceFieldMon(o.fieldRid, o.fieldId);
        if (page === 'explore' && ex.view === 'field') renderField();
      },
      adjust: function (r, u) { var op = r.opt || {}; u.where = o.where + (op.tag || ''); u.corrupt = !!op.corrupt && !/_mia\.|_corrupt\./.test(o.bg || ''); } };
    pveRemote('wild', args, ui, function (e, res) {
      var msg = [], r = e && e.rep, n = r ? r.downs : 0;
      if (o.fieldRid) replaceFieldMon(o.fieldRid, o.fieldId);
      if (r) {
        if (r.spare != null) msg.push('主线任务「引出猎杀者」：已经「假装击败」' + r.spare + ' / ' + r.spareN + ' 只野生精灵。' + (r.spare >= r.spareN ? '天色渐渐暗了下来……去芙罗拉星的「剧情」页，继续主线「猎杀者」。' : ''));
        if (r.caught) { var m = mon(r.caught.u); if (m) msg.push('捕捉到了 ' + (m.shiny ? '异色的' : '') + form(m).name + '（LV' + m.lv + '，' + m.nat + '）！' + (r.caught.added ? '已加入' + tName(acc.active) + '。' : '已收入精灵仓库。')); dailyHit('catch'); }
        if (n) dailyHit('wildWin', n);
        if (r.caught) dailyNote('catch');
        if (r.purge) {
          msg.push('祛除了一只瘴气精灵（' + r.purge.n + ' / ' + r.purge.goal + '）。');
          r.purge.steps.forEach(function (st) {
            msg.push('星球任务「祛除瘴气」：累计击败 ' + st.n + ' 只，经验背包 +' + fmt(st.exp) + '。');
            if (st.title) { msg.push('任务完成！获得称号「' + titleName(st.title) + '」，芙罗拉星的瘴气被彻底祛除了。'); renderTitle(); }
          });
        }
        if (r.pw) {
          if (r.pw.full) msg.push('瘴气驱逐战：今天已经击破 ' + r.pw.cap + ' 次，达到每日上限，明天再来吧。');
          else { msg.push('瘴气驱逐战：击破 +1（今天 ' + r.pw.n + ' / ' + r.pw.cap + '），经验背包 +' + fmt(r.pw.exp) + '。'); if (r.pw.data && !r.pw.data.capped && !r.pw.data.skipped) pwApply(r.pw.data); }
        }
        if (r.kbw) {
          if (r.kbw.full) msg.push('坎伯兰星保卫战：今天已经击破 ' + r.kbw.cap + ' 次，达到每日上限，明天再来吧（剧情需要的击破数照样计入：' + Math.min(r.kbw.me, r.kbw.need) + ' / ' + r.kbw.need + '）。');
          else { msg.push('坎伯兰星保卫战：击破 +1（今天 ' + r.kbw.n + ' / ' + r.kbw.cap + '），经验背包 +' + fmt(r.kbw.exp) + '。' + (r.kbw.me === r.kbw.need ? '你已经击破了 ' + r.kbw.need + ' 只奥多亚克，坎伯兰星的「剧情」页有新的一段了！' : r.kbw.me < r.kbw.need ? '（剧情：' + r.kbw.me + ' / ' + r.kbw.need + '）' : '')); if (r.kbw.data && !r.kbw.data.capped && !r.kbw.data.skipped) kbwApply(r.kbw.data); }
        }
        if (r.trav) msg.push('击败了旅行精灵叶子喵！获得累积经验 ×' + fmt(r.trav.exp) + (r.trav.leaf ? '，她留下了一片「叶子喵的叶片」' : '') + '。');
        if (r.psac) msg.push('它掉下了蘑菇毒囊 ×' + r.psac + '，已放入储存箱（加 5 个药草可以合成解毒药剂）。');
        if (r.horn) msg.push('它掉下了赫菲角片 ×' + r.horn + '，已放入储存箱（60 片可以合成奇声号角）。');
        if (r.iceGot) msg.push('化开的冰块里凿下了远古冰块 ×' + r.iceGot + '，已放入储存箱。');
        if (r.crossDrop) msg.push('获得十字精粹 ×' + r.crossDrop + '，已放入储存箱。');
        if (r.iceDrop) msg.push('它掉下了远古冰块 ×' + r.iceDrop + '，已放入储存箱（100 个可以让亚哆领悟隐藏技能）。');
        if (r.disk) msg.push('它掉下了星盘 ×' + r.disk + '，已放入储存箱（100 个可以让一只幽灵鱼一系领悟隐藏技能）。');
        if (r.bowl) msg.push('放在熔岩原的那碗米饭被吃得一粒不剩。');
        if (r.seeds) msg.push('它掉下了水稻种子 ×' + r.seeds + '，已放入储存箱。');
        dailyHit('pve');
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了。');
      if (o.travel) setTimeout(function () { travelDlg(pickOne(n ? TRAVEL_TALK.win : r && r.res === 'lose' ? TRAVEL_TALK.lose : TRAVEL_TALK.quit), [['知道了', null]]); }, 700);   // 打完夸一句；她会留在原地，满 20 分钟才走
      ex.fighting = false; document.body.classList.remove('story-fight');
      $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
      renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
      if (msg.length) toast(msg.join(''));
    });
  }
  function startWildBattle(o) {
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
    if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var p = team.map(storyMon), a;
    if (o.corrupt) {   // 瘴气异变：强制最高阶段立绘、只会用攻击技能、深度侵蚀双攻 +100%
      var s = SPMAP[o.sid];
      a = [{ id: o.sid, lv: o.lv, moves: puppetMoves(o.sid), nick: '瘴气' + s.name, img: o.shiny === 2 ? (SHINY_SPRITES[o.sid + '_2'] || SHINY_SPRITES[o.sid] || SPRITES[o.sid]) : o.shiny ? (SHINY_SPRITES[o.sid] || SPRITES[o.sid]) : SPRITES[o.sid], shiny: shinyV(o.shiny), miasma: o.miasma, boss: { erode: 1, mute: 1 } }];
    } else {
      a = [storyMon({ sid: o.sid, lv: o.lv, moves: foeMoves(o.sid, o.lv), shiny: shinyV(o.shiny) })];
      if (o.shiny) a[0].nick = '异色' + a[0].nick;
      if (o.taint) { a[0].miasma = o.miasma; a[0].nick = '被污染的' + a[0].nick; }
    }
    seeMon(o.sid, o.lv);
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ p: p, a: a, foe: o.foe || '野生精灵', items: invCopy(), bg: o.bg || null, corrupt: !!o.corrupt && !/_mia\.|_corrupt\./.test(o.bg || ''), bgm: o.corrupt ? 'disCommunication' : null,
      wild: { rate: o.rate, back: o.back, where: o.where, noCatch: !!o.noCatch, spare: !!o.spare },
      onItem: useInv,
      onEnd: function (res, seen, downs) {
        var msg = [];
        if (o.fieldRid) replaceFieldMon(o.fieldRid, o.fieldId);
        if (res === 'spared') {   // 「假装击败」：它逃走了，照样算击败（有经验），并计入主线任务
          downs = (downs || []).concat([{ id: o.sid, lv: o.lv }]);
          var sp = prog('flora2'); sp.spare = Math.min(SPARE_N, (sp.spare || 0) + 1);
          msg.push('主线任务「引出猎杀者」：已经「假装击败」' + sp.spare + ' / ' + SPARE_N + ' 只野生精灵。' + (sp.spare >= SPARE_N ? '天色渐渐暗了下来……去芙罗拉星的「剧情」页，继续主线「猎杀者」。' : ''));
        }
        if (res === 'caught') {
          var m = newMon(o.sid, o.lv), T = acc.teams[acc.active], added = T.length < TEAM_SIZE;
          if (o.shiny) m.shiny = shinyV(o.shiny);
          if (added) T.push(m.u);
          msg.push('捕捉到了 ' + (m.shiny ? '异色的' : '') + form(m).name + '（LV' + o.lv + '，' + m.nat + '）！' + (added ? '已加入' + tName(acc.active) + '。' : '已收入精灵仓库。'));
          dailyHit('catch');
        }
        if (downs && downs.length) { if (!acc.stats) acc.stats = {}; acc.stats.wildWins = (acc.stats.wildWins || 0) + downs.length; dailyHit('wildWin', downs.length); }
        if ((o.taint || (o.corrupt && purgeActive())) && downs && downs.length) msg = msg.concat(purgeHit());   // 瘴气化之后的腐化精灵也计入「祛除瘴气」
        if (o.corrupt && pwOpen() && downs && downs.length) {
          var pd = pwDay();
          if (pd.n < PW.cap) { pd.n++; var pwe = pwExpNow(); earn('pw', '', { exp: pwe }); save(); renderRes(); msg.push('瘴气驱逐战：击破 +1（今天 ' + pd.n + ' / ' + PW.cap + '），经验背包 +' + fmt(pwe) + (pwOnline() ? '。' : '（没有联网，全服进度没有计入）。')); pwHit(); }
          else msg.push('瘴气驱逐战：今天已经击破 ' + PW.cap + ' 次，达到每日上限，明天再来吧。');
        }
        if (o.travel && downs && downs.length) {   // 旅行精灵：累积经验 ×3000，50% 掉落叶片
          var lf = Math.random() < TRAVEL.leaf;
          earn('travel', '', { exp: TRAVEL.exp, items: lf ? { m_lcleaf: 1 } : null });
          msg.push('击败了旅行精灵叶子喵！获得累积经验 ×' + fmt(TRAVEL.exp) + (lf ? '，她留下了一片「叶子喵的叶片」' : '') + '。');
        }
        if (o.travel) setTimeout(function () { travelDlg(pickOne(downs && downs.length ? TRAVEL_TALK.win : res === 'lose' ? TRAVEL_TALK.lose : TRAVEL_TALK.quit), [['知道了', null]]); }, 700);   // 打完夸一句；她会留在原地，满 20 分钟才走
        if (o.sid === 'hephaestus' && downs && downs.length) { var hn = 0; downs.forEach(function () { hn += hornDrop(); }); earn('drop', 'horn', { items: { m_hfhorn: hn } }); msg.push('它掉下了赫菲角片 ×' + hn + '，已放入储存箱（60 片可以合成奇声号角）。'); }
        if (o.sid === 'mush' && downs && downs.length) { var ps0 = 0; downs.forEach(function () { if (Math.random() < 0.1) ps0++; }); if (ps0) { earn('drop', 'psac', { items: { m_psac: ps0 } }); msg.push('它掉下了蘑菇毒囊 ×' + ps0 + '，已放入储存箱。'); } }
        if (o.sid === 'hauris' && downs && downs.length) { var hd = 0; downs.forEach(function () { hd += 50 + Math.floor(Math.random() * 21); }); earn('drop', 'disk', { items: { hrDisk: hd } }); msg.push('它掉下了星盘 ×' + hd + '，已放入储存箱（100 个可以让一只幽灵鱼一系领悟隐藏技能）。'); }   // 2026-10-24
        if (o.bait && (res === 'caught' || (downs && downs.length))) { acc.riceBowl = null; msg.push('放在熔岩原的那碗米饭被吃得一粒不剩。'); }
        if (o.flora && downs && downs.length) {   // 芙罗拉星野外：每击败一只，10% 掉落水稻种子
          var seeds = 0; downs.forEach(function () { if (Math.random() < RICE.seedDrop) seeds++; });
          if (seeds) { earn('drop', 'rice', { items: { s_rice: seeds } }); msg.push('它掉下了水稻种子 ×' + seeds + '，已放入储存箱。'); }
        }
        dailyHit('pve');
        msg = msg.concat(battleRewards(team, seen, downs));
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg.length) toast(msg.join(''));
      } });
  }
  /* ---------- 星球挑战：从左到右一条链，每个节点是一关，按顺序开放；每关三颗星 ----------
   * 在古城防卫部读完支线「芙罗拉星挑战」后开放。第一次点开第二关时插播支线「借来的力量」，之后可以带助战精灵：
   *   自己的配队里挑 4 只 + 1 只助战（明明教官的 LV30 赫菲斯，或好友名片里的助战精灵，服务器接口 /api/helpers）
   * 星级：1 星 = 击败所有敌人；2、3 星看每关的 s2 / s3（nofaint 无精灵倒下、half 结束时全员体力高于一半、super 用过克制对方属性的技能、nostatus 结束时没有异常状态）
   * 存档：acc.chal[关卡 id] = { s: [星1, 星2, 星3], got: 首通时间 } */
  var CHAL = PVE.CHAL;   // 关卡数据和星级判定在 js/engine/pve.js（服务器和浏览器共用，2026-10-25）
  // 星级要求：固定的几种，加上带参数的 'turns:N'（N 回合内获胜）、'st:状态'（让敌人陷入某种异常）、'heal:N'（累计恢复 N 点体力）
  function starTxt(c) {
    if (STAR_TXT[c]) return STAR_TXT[c];
    var p = c.split(':');
    if (p[0] === 'turns') return '在 ' + p[1] + ' 回合内获胜';
    if (p[0] === 'st') return '让一名敌人陷入「' + p[1] + '」状态';   // 2026-11-01：不再用括号提示技能
    if (p[0] === 'heal') return '战斗中累计恢复 ' + p[1] + ' 点体力';
    return c;
  }
  function starOk(c, S, mine) { return PVE.starOk(c, S, mine); }
  function lvTxt(f) { return f.q ? 'LV.??' : 'LV' + f.lv; }
  // 累计星数奖励（2026-10-17）：acc.chalGot[星数] = 领取时间
  var CHAL_STAR = [
    { n: 30, rw: { bgm: 'floraGrass', exp: 30000, energy: 3000 } },
    { n: 60, rw: { bgm: 'floraForest', exp: 60000, energy: 5000 } },
    { n: 90, rw: { bgm: 'floraFallen', exp: 90000, energy: 8000 } },
    { n: 120, rw: { exp: 120000, energy: 10000, items: { floraJade: 100, g_core: 4 } } },
    { n: 150, rw: { exp: 150000, energy: 15000, items: { floraJade: 200, g_core: 8 } } }
  ];
  var CHAL_STARS = { flora: CHAL_STAR, kamble: AWD.CHAL_STAR_KB };   // 2026-11-01：坎伯兰星的路线也有星数奖励（基地音乐 Cumberland1～3）
  function chalP() { return ex.planet === 'kamble' ? 'kamble' : 'flora'; }
  function chalTotal(P) { return CHAL[P || 'flora'].reduce(function (a, x) { return a + chalStars(x.id); }, 0); }
  function chalGot(n, P) { var k = P === 'kamble' ? 'kb:' + n : n; return !!(acc && acc.chalGot && acc.chalGot[k]); }
  function chalStarHTML(total, P) {
    return '<div class="ch-mile">' + CHAL_STARS[P].map(function (x) {
      var got = chalGot(x.n, P), can = !got && total >= x.n;
      return '<div class="ch-mi' + (got ? ' got' : can ? ' can' : '') + '"><b>★ ' + x.n + '</b><span>' + rwList(x.rw).join('、') + '</span>' +
        (got ? '<em>已领取</em>' : can ? '<button type="button" class="btn primary" data-chstar="' + x.n + '">领取</button>' : '<em>' + total + ' / ' + x.n + '</em>') + '</div>';
    }).join('') + '</div>';
  }
  function claimChalStar(n, P) {
    P = P || 'flora';
    var x = CHAL_STARS[P].filter(function (y) { return y.n === n; })[0]; if (!x || chalGot(n, P) || chalTotal(P) < n) return;
    var R = x.rw;
    txRun('chalStar', { n: n, P: P }, function () {   // 服务器按它记的星数结算（js/engine/award.js）
      renderTop(); toast((P === 'kamble' ? '坎伯兰星' : '芙罗拉星') + '挑战路线累计 ' + n + ' 颗星奖励：' + rwList(R).join('、') + (R.bgm ? '。基地音乐可以在基地里切换。' : '。'));
      if (page === 'explore') renderExplore();
    });
  }
  var STAR_TXT = { win: '击败所有敌人', nofaint: '无精灵倒下', half: '战斗结束时，所有出战精灵的体力都高于一半', super: '使用一次克制对方属性的技能', nostatus: '战斗结束时，所有精灵都不处于异常状态',
    noitem: '整场战斗不使用任何道具', nosw: '整场战斗不主动更换出战精灵', lead: '首发精灵在战斗结束时没有倒下',
    crit: '至少打出一次致命一击', up6: '让我方精灵的任意一项能力等级提升到 +6',
    down6: '让敌人的任意一项能力等级下降到 −6', oneshot: '一次攻击造成超过敌人最大体力的伤害',
    dotko: '用异常状态的持续伤害击败一名敌人' };
  // 对战中的「星级要求」下拉面板：每一条当前的状态
  function starLive(c, S, mine) {
    var cs = S.cs || {}, p = c.split(':');
    var keep = function (bad) { return bad ? ['fail', '已失败'] : ['keep', '保持中']; }, now = function (ok) { return ok ? ['now', '目前满足'] : ['not', '目前不满足']; }, got = function (ok, t) { return ok ? ['done', '已达成'] : ['todo', t || '未达成']; };
    if (c === 'win') return ['todo', '进行中'];
    if (c === 'nofaint') return keep(mine.some(function (m) { return m.fainted; }));
    if (c === 'half') return now(mine.every(function (m) { return !m.fainted && m.hp > m.maxhp / 2; }));
    if (c === 'super') return got(S.se && S.se[0] > 0);
    if (c === 'nostatus') return now(mine.every(function (m) { return m.fainted || !Object.keys(m.st || {}).some(function (k) { return m.st[k] > 0; }); }));
    if (c === 'noitem') return keep(cs.items > 0);
    if (c === 'nosw') return keep(cs.sw > 0);
    if (c === 'lead') return keep(!mine[0] || mine[0].fainted);
    if (c === 'crit') return got(cs.crit > 0);
    if (c === 'up6') return got(cs.up6 > 0);
    if (c === 'down6') return got(cs.down6 > 0);
    if (c === 'oneshot') return got(cs.oneShot > 0);
    if (c === 'dotko') return got(cs.dotKO > 0);
    if (p[0] === 'turns') return S.turn - 1 > +p[1] ? ['fail', '已失败'] : ['keep', '已过 ' + (S.turn - 1) + ' / ' + p[1] + ' 回合'];
    if (p[0] === 'st') return got(cs.st && cs.st[p[1]] > 0);
    if (p[0] === 'heal') return got((cs.heal || 0) >= +p[1], (cs.heal || 0) + ' / ' + p[1]);
    return ['todo', ''];
  }
  var MM_HELPER = { key: 'mm', owner: '明明教官', mon: { sid: 'hephaestus', lv: 30, moves: [] } };
  function chalRec(id) { if (!acc.chal) acc.chal = {}; return acc.chal[id] || null; }
  function chalStars(id) { return PVE.chalStars(acc, id); }
  function chalOpen() { return !!(acc && prog('fl_chal').done); }
  function chalLevelOpen(P, i) { return chalOpen() && (P !== 'kamble' || prog('kb1').done) && (i === 0 || chalStars(CHAL[P][i - 1].id) > 0); }
  function helperSet() { var c = acc && acc.card; return !!(c && ((Array.isArray(c.helpers) && c.helpers.some(function (u) { return mon(u); })) || (c.helper != null && mon(c.helper)))); }
  function helperOk() { return prog('fl_chal2').done; }
  function starRow(n, got) { var h = ''; for (var i = 0; i < 3; i++) h += '<i class="' + (got ? (got[i] ? 'on' : '') : i < n ? 'on' : '') + '">★</i>'; return '<span class="ch-stars">' + h + '</span>'; }
  // 好友的助战精灵（联网时从服务器读，几分钟内用缓存）
  function loadHelpers(force) {
    if (!bsOnline() || ex.hpBusy || (!force && Date.now() - ex.helpersT < (ex.hpError ? 10000 : 120000))) return;
    ex.hpBusy = true; ex.hpError = false;
    function finish(r) {
      ex.hpBusy = false;
      ex.helpersT = Date.now();
      if (r && r._code === 200) ex.helpers = r.helpers || [];
      else ex.hpError = true;
      if (page === 'explore' && ((ex.view === 'sites' && ex.fpart === 'challenge') || (ex.view === 'field' && PM.panel === 'challenge'))) renderExplore();
      if ($('tp-dlg')) renderTeamPrep();
    }
    CLOUD.api('GET', '/api/helpers').then(finish, function () { finish(null); });
  }
  function helperList() {
    var L = [MM_HELPER];
    (ex.helpers || []).forEach(function (h) { if (h && h.mon && SPMAP[h.mon.sid]) L.push({ key: 'u:' + h.user + ':' + (h.u != null ? h.u : 0), user: h.user, owner: h.name || h.user, mon: h.mon }); });
    return L;
  }
  function phonePrep() {
    return matchMedia('(max-width:640px), (pointer:coarse) and (max-width:1000px) and (max-height:550px)').matches;
  }
  function prepMon(m, detail) {
    var f = form(m);
    return '<img class="prep-mon-art" src="' + esc(f.img) + '" alt="" draggable="false"><span class="prep-mon-label"><b title="' + esc(f.name) + '">' + esc(f.name) + '</b><span class="prep-mon-meta"><small>LV' + m.lv + '</small>' + tchips(SPMAP[m.sid].types) + (f.shiny ? '<small>异色</small>' : '') + '</span>' +
      (detail ? '<small class="prep-mon-detail" title="' + esc(detail) + '">' + esc(detail) + '</small>' : '') + '</span>';
  }
  function prepNoHelper() {
    return '<span class="prep-mon-art prep-no-art" aria-hidden="true">−</span><span class="prep-mon-label"><b>不带助战</b><small>仅使用自己的精灵</small></span>';
  }
  function prepHelpers(list, selected, attr) {
    function option(h) {
      var on = h ? !!selected && selected.key === h.key : !selected;
      return '<button type="button" class="prep-choice" ' + attr + '="' + (h ? esc(h.key) : '') + '" aria-pressed="' + on + '">' + (h ? prepMon(h.mon, h.owner) : prepNoHelper()) +
        '<span class="prep-check" aria-hidden="true">' + (on ? '✓' : '') + '</span></button>';
    }
    return '<div class="prep-choices prep-helper-choices" role="group" aria-label="可选助战精灵">' + option(null) + list.map(option).join('') + '</div>' +
      (!list.some(function (h) { return h.user; }) ? '<p class="hint prep-help-message" role="status">' + (bsOnline() ? (ex.hpBusy ? '正在读取好友的助战精灵……' : ex.hpError ? '好友助战暂时无法读取，请稍后重试。' : '暂无好友设置助战精灵。') : '联网登录后可借用好友的精灵。') + '</p>' : '');
  }
  function chalTeam() {   // 这一关的出战精灵：自己的（按配队顺序）+ 助战
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean), tk = acc.active + ':' + team.map(function (m) { return m.u; }).join(',');
    if (!ex.chalOwn || ex.chalTk !== tk) { ex.chalOwn = team.map(function (m) { return m.u; }); ex.chalTk = tk; }   // 配队变了就重新全选
    var HP = ex.chalHelper && helperOk() ? helperList().filter(function (h) { return h.key === ex.chalHelper; })[0] : null;
    if (ex.chalHelper && !HP) ex.chalHelper = null;
    var own = team.filter(function (m) { return ex.chalOwn.indexOf(m.u) >= 0; }).slice(0, HP ? 4 : 5);
    return { team: team, own: own, helper: HP };
  }
  function chalPage(P, preview) {
    if (!chalOpen()) {
      return '<div class="fl-soon"><span class="tape r"></span><b>挑战 · 关卡副本</b><p>古城防卫部的明明教官在芙罗拉星上划出了一条挑战路线：一关接一关，每一关都会根据表现评出 1~3 颗星。</p><p class="stars3" aria-hidden="true">☆ ☆ ☆</p>' +
        (prog('flora1').done ? '<p class="hint">去荆楚号 · 襄阳 · 古城防卫部，找明明教官接取挑战任务。</p><button type="button" class="btn primary" data-tpgo="襄阳">前往古城防卫部</button>' : '<p class="hint">读完主线「降临芙罗拉」后，去古城防卫部找明明教官。</p>') + '</div>';
    }
    if (P === 'kamble' && !prog('kb1').done) return '<div class="fl-soon"><span class="tape r"></span><b>挑战 · 关卡副本</b><p class="hint">读完第二章第十二段「远航」、抵达坎伯兰星后开放。</p></div>';
    if (ex.chalP !== P) { ex.chalP = P; ex.chal = null; }   // 换了星球：重新选关
    var L = CHAL[P], sel = ex.chal != null && L[ex.chal] && (preview || chalLevelOpen(P, ex.chal)) ? ex.chal : (function () { var k = 0; L.forEach(function (x, i) { if (chalLevelOpen(P, i)) k = i; }); return k; })();
    ex.chal = sel;
    if (helperOk()) loadHelpers();
    var total = L.reduce(function (a, x) { return a + chalStars(x.id); }, 0);
    setTimeout(function () { var c = document.querySelector('.ch-chain'), n = c && c.querySelector('.ch-node.sel'); if (n) c.scrollLeft = n.offsetLeft - c.clientWidth / 2 + n.offsetWidth / 2; }, 0);   // 50 关横向排开：自动滚到选中的那一关
    var chain = '<ol class="ch-chain">' + L.map(function (x, i) {
      var open = chalLevelOpen(P, i), n = chalStars(x.id), r = acc.chal && acc.chal[x.id];
      return '<li class="ch-node' + (open ? '' : ' locked') + (n ? ' clear' : '') + (i === sel ? ' sel' : '') + '"><button type="button" data-chal="' + i + '"' + (open ? '' : ' disabled') + ' aria-label="第 ' + (i + 1) + ' 关' + (open ? '' : '（未开放）') + '">' +
        '<span class="ch-no">' + (open ? i + 1 : '🔒') + '</span>' + starRow(n, r && r.s) + '<b>' + esc(x.n) + '</b></button></li>';
    }).join('') + '</ol>';
    var x = L[sel], rec = acc.chal && acc.chal[x.id], T = chalTeam(), conds = ['win', x.s2, x.s3];
    var foes = x.foes.map(function (f) { var k = wildKnown(f.sid), fm = form(f); return '<li>' + (k ? '<img src="' + fm.img + '" alt="">' : silTag(f.sid, fm.stage)) + '<span><b>' + (k ? esc(fm.name) : '？？？') + '</b><small>' + lvTxt(f) + '</small></span></li>'; }).join('');
    var ownHTML = T.team.map(function (m) {
      var on = T.own.indexOf(m) >= 0, f = form(m), dis = !on && T.own.length >= (T.helper ? 4 : 5);
      return '<button type="button" class="ch-mon' + (on ? ' on' : '') + '" data-chown="' + m.u + '"' + (dis ? ' disabled' : '') + ' aria-pressed="' + on + '"><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>LV' + m.lv + '</small></button>';
    }).join('');
    var helpHTML = !helperOk() ? (sel >= 1 ? '' : '<p class="hint">通过第一关后，第二关会解锁助战精灵。</p>') : preview ?
      '<button type="button" class="prep-choice" data-map-helper="1" aria-haspopup="dialog">' + (T.helper ? prepMon(T.helper.mon, T.helper.owner) : prepNoHelper()) +
      '<strong>' + (T.helper ? '更换助战' : '选择助战') + ' ›</strong></button>' : prepHelpers(helperList(), T.helper, 'data-chhelp');
    var ready_ = T.own.length > 0 && chalLevelOpen(P, sel);
    return '<div class="ch-wrap"><div class="ch-head"><b>' + (P === 'kamble' ? '坎伯兰星' : '芙罗拉星') + ' · 挑战路线</b><span class="hint">共 ' + L.length + ' 关 · 已获得 ' + total + ' / ' + L.length * 3 + ' 颗星</span></div>' + chalStarHTML(total, P) + chain +
      '<article class="ch-detail"><span class="tape r"></span><div class="ch-dh"><span class="sc-tag">第 ' + (sel + 1) + ' 关</span><h3>' + esc(x.n) + '</h3>' + starRow(chalStars(x.id), rec && rec.s) + '</div>' +
      '<div class="ch-cols"><div><h4>敌人</h4><ul class="ch-foes">' + foes + '</ul>' +
      '<h4>星级要求</h4><ol class="ch-conds">' + conds.map(function (c, k) { var got = rec && rec.s[k]; return '<li class="' + (got ? 'ok' : '') + '"><span class="ch-star">' + (got ? '★' : '☆') + '</span>' + starTxt(c) + '</li>'; }).join('') + '</ol>' +
      '<p class="ch-rw"><b>首次通关奖励</b>　' + rwList(x.reward).map(function (t) { return '<span class="chip">' + t + '</span>'; }).join(' ') + (rec && rec.got ? '<span class="hint">（已领取）</span>' : '') + '</p></div>' +
      '<div><h4>出战精灵 <span class="hint">' + (T.helper ? '自己的 ' + T.own.length + ' / 4 只 + 1 只助战' : '自己的 ' + T.own.length + ' / 5 只') + '，点一下选上或取下</span></h4><div class="ch-mons">' + (ownHTML || '<p class="hint">当前配队是空的。</p>') + '</div>' +
      '<h4>助战精灵</h4>' + helpHTML + '</div></div>' +
      '<div class="ch-go"><button type="button" class="btn primary" data-chgo="' + sel + '"' + (ready_ ? '' : ' disabled') + '>开始挑战</button><span class="hint">战斗中可以使用补药；挑战失败不会有任何损失，可以反复挑战。</span></div></article>' + cbHTML(P) + '</div>';
  }
  // 出战顺序：自己的精灵用 'u' + 编号，助战精灵用 'h'；排在第一个的就是首发
  function chalLineup() {
    var T = chalTeam(), L = T.own.map(function (m) { return { k: 'u' + m.u, m: m }; });
    if (T.helper) L.push({ k: 'h', h: T.helper });
    var ord = ex.chalOrder || [];
    L.sort(function (a, b) { var ia = ord.indexOf(a.k), ib = ord.indexOf(b.k); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
    return L;
  }
  function helperSpec(Hp) { var hm = storyMon({ sid: Hp.mon.sid, lv: Hp.mon.lv, moves: Hp.mon.moves || [], ev: Hp.mon.ev || null, nat: Hp.mon.nat || null, iv: Hp.mon.iv || null, shiny: shinyV(Hp.mon.shiny) }); hm.nick = hm.nick + '（' + Hp.owner + '）'; return hm; }
  // 首发选择面板：选好精灵、点「开始挑战」后弹出，拖动调整出战顺序
  function openLineup(P, i, fromHelpers) {
    var x = CHAL[P][i]; if (!x) return;
    var L = chalLineup(); if (!L.some(function (e) { return e.m; })) return;
    var old = $('lu-dlg'); if (old) old.remove();
    var d = document.createElement('div'), trigger = document.activeElement;
    d.className = 'soc-dlg'; d.id = 'lu-dlg';
    var card = function (e) {
      var f = e.m ? form(e.m) : form(e.h.mon), lv = e.m ? e.m.lv : e.h.mon.lv;
      return '<li class="lu-card" data-k="' + e.k + '"><span class="lu-no"></span><img src="' + f.img + '" alt="" draggable="false"><b>' + esc(f.name) + '</b><small>LV' + lv + (e.h ? ' · 助战（' + esc(e.h.owner) + '）' : '') + '</small>' + tchips(SPMAP[e.m ? e.m.sid : e.h.mon.sid].types) + '</li>';
    };
    d.innerHTML = '<div class="soc-box lu-box" role="dialog" aria-modal="true" aria-label="出战顺序"><span class="tape l"></span><span class="tape r"></span>' +
      '<span class="step">第 ' + (i + 1) + ' 关「' + esc(x.n) + '」</span><h2>' + (fromHelpers ? '第 2 步 · ' : '') + '出战顺序</h2><p class="hint">按住精灵拖动调整顺序，排在第一位的是首发。</p>' +
      '<ol class="lu-list" id="lu-list">' + L.map(card).join('') + '</ol>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-lux="1">' + (fromHelpers ? '上一步' : '返回修改') + '</button><button type="button" class="btn primary" data-lugo="1">开始战斗</button></div></div>';
    document.body.appendChild(d);
    var list = d.querySelector('#lu-list'), back = d.querySelector('[data-lux]'), start = d.querySelector('[data-lugo]');
    var mark = function () { Array.prototype.forEach.call(list.children, function (li, k) { li.querySelector('.lu-no').textContent = k ? '第 ' + (k + 1) + ' 位' : '首发'; li.classList.toggle('lead', !k); }); };
    var order = function () { return Array.prototype.map.call(list.children, function (li) { return li.dataset.k; }); };
    mark();
    // 拖动排序（和精灵背包统一，见 battle-ui.js 的 HSUI.sortable）
    HSUI.sortable(list, function () { mark(); });
    back.focus({ preventScroll: true });
    function goBack() {
      ex.chalOrder = order(); d.remove();
      var previous = fromHelpers ? document.querySelector('[data-map-helper-next]') : trigger;
      if (previous && previous.isConnected && previous.getClientRects().length) previous.focus({ preventScroll: true });
    }
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); goBack(); }
      if (e.key === 'Tab' && document.activeElement === (e.shiftKey ? back : start)) {
        e.preventDefault(); (e.shiftKey ? start : back).focus();
      }
    });
    d.addEventListener('click', function (e) {
      var t = e.target;
      if (t === d || t.closest('[data-lux]')) { goBack(); return; }
      if (t.closest('[data-lugo]')) {
        ex.chalOrder = order(); d.remove();
        if (fromHelpers) { PM.helpers = false; renderField(); }
        startChal(P, i, ex.chalOrder);
      }
    });
  }
  function sconds0(x) { return ['win', x.s2, x.s3]; }
  function chalStarsOpt(i, x, sconds) {
    return { title: '第 ' + (i + 1) + ' 关「' + x.n + '」星级要求', list: function (S) { var mine = S.sides[0].team, rec = acc.chal && acc.chal[x.id]; return sconds.map(function (c, k) { var st = starLive(c, S, mine); return { t: starTxt(c), st: st[0], s: st[1], had: !!(rec && rec.s[k]) }; }); } };
  }
  function startChalRemote(P, i, x, sconds) {
    var L = chalLineup(), HP = null;
    L.forEach(function (e) { if (e.h) HP = e.h; });
    var helper = HP ? (HP.key === 'mm' ? 'mm' : { user: HP.user, u: +String(HP.key).split(':').pop() }) : null;
    if (bsOnline()) L.forEach(function (e) { if (e.h && e.h.user) CLOUD.api('POST', '/api/helper-use', { owner: e.h.user }).catch(function () {}); });   // 借了好友的助战：给主人记一次
    pveRemote('chal', { P: P, i: i, line: L.map(function (e) { return e.m ? e.m.u : 'h'; }), helper: helper }, { bg: BG[x.bg] || null, stars: chalStarsOpt(i, x, sconds) }, function (e, res) {
      var msg = [];
      if (e) {
        var r = e.rep;
        if (r.res === 'win' && r.ok) {
          msg.push('挑战第 ' + (i + 1) + ' 关「' + x.n + '」通过！本次 ' + r.ok.filter(Boolean).length + ' 颗星' + (r.after > r.before && r.before ? '，最好成绩提升到 ' + r.after + ' 颗星' : '') + '。');
          var miss = sconds.filter(function (c, k) { return !r.ok[k]; }).map(starTxt);
          if (miss.length) msg.push('没拿到的星：' + miss.join('；') + '。');
          if (r.first) msg.push('首次通关奖励：' + rwList(x.reward).join('、') + '。');
          if (CHAL[P][i + 1] && !r.before) { ex.chal = i + 1; msg.push('第 ' + (i + 2) + ' 关已开放。'); }
          var tot = chalTotal(P), mi = CHAL_STARS[P].filter(function (y) { return tot >= y.n && !chalGot(y.n, P); });
          if (mi.length) msg.push('累计星数达到 ' + mi[mi.length - 1].n + ' 颗，挑战页上方可以领取星数奖励！');
        } else if (r.res !== 'win') msg.push(e.quit ? '退出了挑战。' : '挑战失败了……调整一下出战精灵再来吧。');
        dailyHit('pve');
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了，关卡记录没有变化。');
      bossBack('sites', function () { ex.planet = P; ex.fpart = 'challenge'; });
      if (msg.length) toast(msg.join(''));
    });
  }
  function startChal(P, i, ord) {
    var x = CHAL[P][i]; if (!x || !chalLevelOpen(P, i)) return;
    var T = chalTeam(); if (!T.own.length) return;
    ex.chalOrder = ord || ex.chalOrder;
    if (srvMode()) return startChalRemote(P, i, x, sconds0(x));
    var L = chalLineup(), own = L.filter(function (e) { return e.m; }).map(function (e) { return e.m; });
    var p = L.map(function (e) { return e.m ? storyMon(e.m) : helperSpec(e.h); });
    if (bsOnline()) L.forEach(function (e) { if (e.h && e.h.user) CLOUD.api('POST', '/api/helper-use', { owner: e.h.user }).catch(function () {}); });   // 借了好友的助战：给主人记一次
    var a = x.foes.map(function (f) { seeMon(f.sid, Math.min(f.lv, MAX_LV)); var o = storyMon({ sid: f.sid, lv: f.lv, moves: [] }); if (f.q) o.lvq = 1; return o; });
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    var sconds = ['win', x.s2, x.s3];
    window.HSBATTLE.start({ kind: 'chal', p: p, a: a, foe: '挑战第 ' + (i + 1) + ' 关「' + x.n + '」', bgm: 'stage',
      stars: { title: '第 ' + (i + 1) + ' 关「' + x.n + '」星级要求', list: function (S) { var mine = S.sides[0].team, rec = acc.chal && acc.chal[x.id]; return sconds.map(function (c, k) { var st = starLive(c, S, mine); return { t: starTxt(c), st: st[0], s: st[1], had: !!(rec && rec.s[k]) }; }); } }, items: invCopy(), bg: BG[x.bg] || null, onItem: useInv,
      onEnd: function (res, seen, downs, quit, S) {
        var msg = [];
        if (res === 'win' && S) {
          var mine = S.sides[0].team, conds = ['win', x.s2, x.s3];
          var ok = conds.map(function (c) { return starOk(c, S, mine); });
          if (!acc.chal) acc.chal = {};
          var r = acc.chal[x.id] || (acc.chal[x.id] = { s: [false, false, false] }), before = chalStars(x.id);
          ok.forEach(function (v, k) { if (v) r.s[k] = true; });
          msg.push('挑战第 ' + (i + 1) + ' 关「' + x.n + '」通过！本次 ' + ok.filter(Boolean).length + ' 颗星' + (chalStars(x.id) > before && before ? '，最好成绩提升到 ' + chalStars(x.id) + ' 颗星' : '') + '。');
          var miss = conds.filter(function (c, k) { return !ok[k]; }).map(starTxt);
          if (miss.length) msg.push('没拿到的星：' + miss.join('；') + '。');
          if (!r.got) { r.got = Date.now(); earn('chalFirst', x.id, { exp: x.reward.exp, energy: x.reward.energy, items: x.reward.items }); msg.push('首次通关奖励：' + rwList(x.reward).join('、') + '。'); }
          if (CHAL[P][i + 1] && !before) { ex.chal = i + 1; msg.push('第 ' + (i + 2) + ' 关已开放。'); }
          var tot = chalTotal(P), mi = CHAL_STARS[P].filter(function (y) { return tot >= y.n && !chalGot(y.n, P); });
          if (mi.length) msg.push('累计星数达到 ' + mi[mi.length - 1].n + ' 颗，挑战页上方可以领取星数奖励！');
        } else if (res !== 'win') msg.push(quit ? '退出了挑战。' : '挑战失败了……调整一下出战精灵再来吧。');
        dailyHit('pve');
        var ownSeen = seen ? L.map(function (e, k) { return e.m ? seen[k] : null; }).filter(function (v) { return v !== null; }) : null;
        msg = msg.concat(battleRewards(own, ownSeen, downs));
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = 'sites'; ex.planet = P; ex.fpart = 'challenge';
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg.length) toast(msg.join(''));
      } });
  }
  function chalClick(b) {
    if (b.dataset.chstar) { claimChalStar(+b.dataset.chstar, chalP()); renderExplore(); return true; }
    if (b.dataset.tpgo) { ex.planet = 'jingchu'; teleport(b.dataset.tpgo); return true; }
    if (b.dataset.chal != null && b.dataset.chal !== undefined && !b.disabled) {
      var i = +b.dataset.chal; ex.chal = i;
      // 第一次点开第二关：插播支线「借来的力量」，读完自动选上明明教官的赫菲斯
      if (i === 1 && chalP() === 'flora' && unlocked('fl_chal2') && !prog('fl_chal2').done) { ex.chalHelper = 'mm'; startVN('fl_chal2', 'replay', $('pg-explore'), true); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return true; }
      renderExplore(); return true;
    }
    if (b.dataset.chown) {
      var u = +b.dataset.chown, k = ex.chalOwn.indexOf(u);
      if (k >= 0) ex.chalOwn.splice(k, 1); else ex.chalOwn.push(u);
      renderExplore(); return true;
    }
    if (b.dataset.chhelp !== undefined) {
      ex.chalHelper = b.dataset.chhelp || null;
      if (ex.chalHelper) { var T = chalTeam(); if (T.own.length > 4) ex.chalOwn = T.own.slice(0, 4).map(function (m) { return m.u; }); }
      renderExplore(); return true;
    }
    if (b.dataset.chgo) {
      var gi = +b.dataset.chgo; if (!chalLevelOpen(chalP(), gi)) return true;
      if (gi === 1 && chalP() === 'flora' && unlocked('fl_chal2') && !prog('fl_chal2').done) { ex.chalHelper = 'mm'; startVN('fl_chal2', 'replay', $('pg-explore'), true); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return true; }   // 第二关：先强制播完明明教官的助战教学
      if (phonePrep() && helperOk() && PM.panel === 'challenge' && PM.challenge === 'level') {
        if (ex.hpError) loadHelpers(true);
        PM.helpers = true; renderField(); return true;
      }
      openLineup(chalP(), gi); return true;
    }
    return false;
  }



  /* ---------- CG 画廊（2026-10-17）：星球剧情页的第三栏，展示这颗星球的剧情里已经看过的 CG ---------- */
  var CG_NAME = { travelcat: '初遇叶子喵', leafsave: '光芒乍现' };
  function cgSrc(k, land) { var c = CG[k]; if (!c) return ''; var o = land ? c.land : c; return o ? (o[gender()] || o.m) : ''; }
  function cgList(sites) {   // 按剧情顺序列出这些剧情里出现的 CG：[{ k, site }]
    var out = [];
    sites.forEach(function (id) { (SCRIPT[id] || []).forEach(function (st) { if (st.cg && CG[st.cg] && !out.some(function (x) { return x.k === st.cg; })) out.push({ k: st.cg, site: id }); }); });
    return out;
  }
  function cgGot(k, site) { return !!((acc.cgSeen && acc.cgSeen[k]) || prog(site).done); }
  function cgGallery(sites) {
    var L = cgList(sites), n = L.filter(function (x) { return cgGot(x.k, x.site); }).length;
    if (!L.length) return '<p class="hint fl-none">这颗星球的剧情里还没有 CG。</p>';
    return '<p class="hint cg-count">已解锁 ' + n + ' / ' + L.length + ' 张 · 点击查看大图</p><div class="cg-grid">' + L.map(function (x) {
      var S = SITES[x.site], got = cgGot(x.k, x.site);
      return got ? '<button type="button" class="cg-th" data-cgview="' + x.k + '"><span class="cg-img" style="background-image:url(' + cgSrc(x.k) + ')"></span><b>' + esc(CG_NAME[x.k] || x.k) + '</b><small>' + esc(S.chapter) + '</small></button>'
        : '<div class="cg-th locked"><span class="cg-img"><i>？</i></span><b>？？？</b><small>在「' + esc(S.chapter) + '」中解锁</small></div>';
    }).join('') + '</div>';
  }
  function openCgView(k) {
    var old = $('cgv-dlg'); if (old) old.remove();
    var land = cgSrc(k, true), d = document.createElement('div'); d.className = 'cgv-dlg'; d.id = 'cgv-dlg';
    d.innerHTML = '<div class="cgv-box" role="dialog" aria-modal="true" aria-label="' + esc(CG_NAME[k] || 'CG') + '"><img id="cgv-img" src="' + cgSrc(k) + '" alt="' + esc(CG_NAME[k] || '') + '">' +
      '<div class="cgv-bar"><b>' + esc(CG_NAME[k] || k) + '</b>' + (land ? '<button type="button" class="btn" data-cgflip="1">切换横版 / 竖版</button>' : '') + '<button type="button" class="btn primary" data-cgx="1">关闭</button></div></div>';
    document.body.appendChild(d);
    var isLand = false;
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-cgflip]')) { isLand = !isLand; $('cgv-img').src = cgSrc(k, isLand); return; }
      if (e.target === d || e.target.closest('[data-cgx]')) d.remove();
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('cgv-dlg')) $('cgv-dlg').remove(); });

  /* ---------- 对战奖励 ---------- */
  var REW = { collect: false, capture: false, lines: [], gains: [] };
  var REW_CURRENCIES = {
    energy: ['能量', '用于购买道具、扩建区域和兑换部分活动货币。'],
    tokens: ['竞技代币', '在竞技对战的代币商店兑换奖励。'],
    twTok: ['先驱代币', '在先驱之塔的代币商店兑换道具。'],
    merit: ['功勋点', '获得功勋点时同步积累功勋经验，可在授勋馆晋升军衔。']
  };
  function rewBalances() {
    return { exp: acc.exp, energy: acc.energy, tokens: acc.tokens, merit: acc.merit, twTok: acc.tower && acc.tower.tok };
  }
  function rewLocal(snap) {
    var loot = { items: {} };
    if (!acc || !snap) return loot;
    var current = rewBalances();
    Object.keys(current).forEach(function (k) { loot[k] = Math.max(0, (current[k] || 0) - (snap.wallet[k] || 0)); });
    Object.keys(acc.items || {}).forEach(function (k) {
      var n = acc.items[k] - (snap.items[k] || 0);
      if (n > 0) loot.items[k] = n;
    });
    return loot;
  }
  function rewQuestState() {
    var out = {}, now = Date.now(), day = PVE.bjDay(now);
    function add(key, category, name, value, target) {
      if (value > 0) out[key] = { category: category, name: name, value: Math.min(value, target), target: target };
    }
    var D = acc.daily;
    if (D && D.date === day) (D.list || []).forEach(function (t) {
      var spec = QST.DAILY[t.id];
      if (spec && !t.c) add(day + ':daily:' + t.id, '每日任务', spec.t, t.p, spec.n);
    });
    QST.pathState(acc, questRankData()).forEach(function (L) {
      var category = '挑战任务 · LEVEL ' + L.level.n;
      L.steps.forEach(function (S) { add('path:' + S.spec.id, category, S.spec.label, S.value, S.spec.target); });
      if (L.open && L.done && !L.claimed) add('stage:' + L.level.n, category, L.level.name + ' · 阶段大奖可领取', 1, 1);
    });
    var story = acc.story || {};
    Object.keys(story).forEach(function (id) {
      if (!SITES[id] || (!story[id].done && story[id].bt !== 'win')) return;
      var W = WQ.find(function (w) { return w.site === id; }), key = W ? W.id : id;
      if (story[id].done) add('story:' + key, qCategoryName(key), qName(key), 1, 1);
      else add('fight:' + key, qCategoryName(key), qName(key) + ' · 剧情对战', 1, 1);
    });
    if (story.flora2 && story.flora2.done) add('spare', '主线任务', '引出猎杀者', spareN(), SPARE_N);
    if (story.rare && story.rare.done) add('rare', '支线任务', '捕捉一种稀有精灵', Number(!!rareOwned()), 1);
    add('purge', '星球任务', '祛除瘴气', acc.purge && acc.purge.n, PURGE.goal);
    add('kbw', '主线任务', '坎伯兰星保卫战 · 击破奥多亚克', acc.kbwK, KBW.need);
    if (acc.pwd && acc.pwd.d === day) add(day + ':pw', '星球任务', '瘴气驱逐战 · 今日击破', acc.pwd.n, PW.cap);
    if (acc.kbwd && acc.kbwd.d === day) add(day + ':kbw', '星球任务', '坎伯兰星保卫战 · 今日击破', acc.kbwd.n, KBW.cap);
    if (CHRISTMAS.sceneOpen(acc, 1)) {
      var C = CHRISTMAS.read(acc, now);
      CHRISTMAS.TASKS.forEach(function (t) {
        if (!C.claimed[t.id]) add(day + ':xmas:' + t.id, '活动任务 · Vanber 的圣诞任务', t.t, C.progress[t.id], t.n);
      });
    }
    if (HIGHLAND.ready(acc)) add('knight', '活动任务', '首次击败鲁普雷希特骑士的召唤精灵', 1, 1);
    return out;
  }
  function rewQuestHTML(tasks) {
    if (!tasks.length) return '';
    return '<section class="rw-quests"><h3 class="rw-h">任务进度</h3><ul>' + tasks.map(function (t) {
      var done = t.value >= t.target;
      return '<li' + (done ? ' class="rw-quest-done"' : '') + '><div><small>' + esc(t.category) + '</small><b>' + esc(t.name) + '</b></div>' +
        '<strong>' + (done ? '✓ 已完成' : fmt(t.value) + ' / ' + fmt(t.target)) + '</strong></li>';
    }).join('') + '</ul></section>';
  }
  function rewItemInfo(k) {
    var info = itemInfo(k);
    if (info) return '<dl><div><dt>简介</dt><dd>' + esc(info.intro) + '</dd></div><div><dt>用途</dt><dd>' + esc(info.use) +
      '</dd></div><div><dt>获得方式</dt><dd>' + esc(info.get) + '</dd></div></dl>';
    var it = itemRecord(k);
    var description = SUMMON.INS[k] ? SUMMON.insDesc(k) : it && (it.d || it.sd);
    return description ? '<p>' + esc(description) + '</p>' : '';
  }
  function rewLootEvents(d) {
    var panel = d.querySelector('.rw-settlement'), detail = d.querySelector('#rw-loot-detail');
    var closeButton = detail.querySelector('[data-rwdetail-close]'), content = detail.querySelector('[data-rwdetail-content]');
    var anchor = null, pinned = false;
    function close(restoreFocus) {
      if (!anchor) return;
      if (restoreFocus) anchor.focus({ preventScroll: true });
      anchor.removeAttribute('aria-describedby');
      anchor.setAttribute('aria-expanded', 'false');
      detail.hidden = true;
      anchor = null;
      pinned = false;
    }
    function show(button, pin) {
      if (anchor !== button) {
        close(false);
        anchor = button;
        content.replaceChildren(button.nextElementSibling.content.cloneNode(true));
      }
      pinned = pin;
      anchor.setAttribute('aria-describedby', detail.id);
      anchor.setAttribute('aria-expanded', 'true');
      closeButton.hidden = !pin;
      detail.classList.toggle('is-pinned', pin);
      detail.hidden = false;
      var a = button.getBoundingClientRect(), box = panel.getBoundingClientRect();
      var top = a.bottom - box.top, height = detail.offsetHeight;
      if (top + height + 8 > panel.clientHeight) top = a.top - box.top - height;
      detail.style.left = Math.max(8, Math.min(a.left - box.left, panel.clientWidth - detail.offsetWidth - 8)) + 'px';
      detail.style.top = Math.max(8, Math.min(top, panel.clientHeight - height - 8)) + 'px';
      if (pin) closeButton.focus({ preventScroll: true });
    }
    d.addEventListener('pointerover', function (e) {
      var b = e.target.closest('.rw-loot-card');
      if (e.pointerType === 'mouse' && b && !pinned && b !== anchor) show(b, false);
    });
    d.addEventListener('pointerout', function (e) {
      if (!pinned && anchor && anchor.contains(e.target) && !anchor.contains(e.relatedTarget)) close(false);
    });
    d.addEventListener('focusin', function (e) {
      if (!pinned && e.target.matches('.rw-loot-card:focus-visible') && e.target !== anchor) show(e.target, false);
    });
    d.addEventListener('focusout', function (e) {
      if (!pinned && e.target === anchor) close(false);
    });
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-rewok]')) { d.remove(); return; }
      var b = e.target.closest('.rw-loot-card');
      if (b) {
        if (pinned && b === anchor) close(false);
        else show(b, true);
      } else if (e.target.closest('[data-rwdetail-close]')) close(true);
      else if (!detail.contains(e.target)) close(false);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && anchor) {
        e.preventDefault(); e.stopPropagation(); close(pinned);
      }
    });
    d.querySelector('.rw-body').addEventListener('scroll', function () { close(detail.contains(document.activeElement)); }, { passive: true });
  }
  function rewWrap() {
    if (!window.HSBATTLE || HSBATTLE._rew) return;
    var start0 = HSBATTLE.start;
    HSBATTLE.start = function (opt) {
      var end0 = opt.onEnd, customReward = opt.rewardPanel === false;
      var snap = acc && !customReward ? { wallet: rewBalances(), items: Object.assign({}, acc.items), next: acc.next, quests: rewQuestState() } : null;
      opt.onEnd = function () {
        REW = { collect: !customReward, capture: !customReward, lines: [], gains: [], res: arguments[0] };
        try { return end0 && end0.apply(this, arguments); }
        finally {
          REW.collect = false;
          if (!customReward) {
            if (!REW.loot) {
              REW.loot = rewLocal(snap);
              REW.received = acc && snap ? acc.mons.filter(function (m) { return m.u >= snap.next; }) : [];
            }
            var quests = acc && snap ? rewQuestState() : {};
            REW.tasks = Object.keys(quests).filter(function (k) { return quests[k].value > (snap.quests[k] && snap.quests[k].value || 0); }).map(function (k) { return quests[k]; });
            setTimeout(rewShow, 0);
          }
        }
      };
      return start0(opt);
    };
    HSBATTLE._rew = true;
  }
  function rewShow() {
    REW.capture = false;
    var rows = [];
    REW.lines.forEach(function (t) { String(t).split(/(?<=[。！：])/).forEach(function (x) { x = x.trim().replace(/：$/, '。'); if (x && !/^[^，。]*获得了 [\d,]+ 点经验/.test(x) && !/^经验背包 \+[\d,]+。?$/.test(x)) rows.push(x); }); });
    var pool = Math.round(REW.loot.exp || 0), win = REW.res === 'win';
    function tile(icon, name, count, detail, stock) {
      return '<li><button type="button" class="rw-loot-card" aria-controls="rw-loot-detail" aria-expanded="false"><span class="rw-loot-icon">' + icon +
        '</span><b>' + esc(name) + '</b><strong>×' + fmt(count) + '</strong></button><template><div class="rw-loot-caption"><span class="rw-loot-icon">' + icon +
        '</span><div><b>' + esc(name) + '</b><small>本场获得 ×' + fmt(count) + (stock == null ? '' : ' · 现有 ' + fmt(stock)) + '</small></div></div>' + detail + '</template></li>';
    }
    var balances = acc ? rewBalances() : {};
    var loots = Object.keys(REW_CURRENCIES).filter(function (k) { return REW.loot[k] > 0; }).map(function (k) {
      var currency = REW_CURRENCIES[k];
      return tile(H.itemIcon(k), currency[0], REW.loot[k], '<p>' + esc(currency[1]) + '</p>', balances[k]);
    }).concat(Object.keys(REW.loot.items).map(function (k) {
      return tile(storageIcon(k), itemName(k), REW.loot.items[k], rewItemInfo(k), acc && acc.items[k]);
    }), REW.received.map(function (m) {
      var f = form(m);
      var info = '<p>LV' + m.lv + ' · ' + esc(SPMAP[m.sid].types.join('／')) + ' · ' + esc(m.nat) + (m.shiny ? ' · 异色' : '') + '</p>';
      if (f.d) info += '<p>' + esc(f.d) + '</p>';
      return tile('<img src="' + f.img + '" alt="">', f.name, 1, info);
    })).join('');
    var g = {}, order = [];
    REW.gains.forEach(function (x) { if (!g[x.u]) { g[x.u] = { u: x.u, lv0: x.lv0, exp0: x.exp0, amt: 0 }; order.push(x.u); } g[x.u].amt += x.amt; });
    var tasks = rewQuestHTML(REW.tasks);
    if (!win && !rows.length && !order.length && !pool && !loots && !tasks) return;
    var old = $('rew-dlg'); if (old) old.remove();
    var frac = function (lv, exp) { if (lv >= MAX_LV) return 1; var a = expAt(lv), b = expAt(lv + 1); return Math.max(0, Math.min(1, (exp - a) / (b - a))); };
    var monsH = order.map(function (u) {
      var x = g[u], m = mon(u); if (!m) return '';
      var f = form(m), up = m.lv > x.lv0, f0 = frac(x.lv0, x.exp0), f1 = atCap(m) ? 1 : frac(m.lv, m.exp);
      return '<li class="rw-mon"><img src="' + f.img + '" alt=""><div class="rw-mt"><b>' + esc(f.name) + '</b><span class="rw-lv">LV' + x.lv0 + (up ? ' → <em>LV' + m.lv + '</em>' : '') + '</span>' +
        '<div class="rw-bar" data-f0="' + f0 + '" data-f1="' + f1 + '" data-up="' + (m.lv - x.lv0) + '"><i style="width:' + (f0 * 100) + '%"></i></div>' +
        (atCap(m) ? '<small>已到等级上限</small>' : '') + '</div><strong class="rw-num" data-n="' + x.amt + '">+' + fmt(x.amt) + ' 经验</strong></li>';
    }).join('');
    var d = document.createElement('div'); d.className = 'soc-dlg rew-dlg'; d.id = 'rew-dlg';
    var notes = rows.length ? '<ul class="rw-rows">' + rows.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '';
    d.innerHTML = '<section class="soc-box rew-box rw-settlement' + (win ? ' rw-win' : '') + '" role="dialog" aria-modal="true" aria-labelledby="rw-title">' +
      '<header class="rw-head"><h2 id="rw-title">' + ({ win: '胜利！', lose: '失败了', caught: '捕捉成功！', flee: '顺利逃走了', spared: '手下留情' }[REW.res] || '战斗结算') + '</h2></header>' +
      '<div class="rw-body">' +
      (loots ? '<section><h3 class="rw-h">战利品</h3><ul class="rw-loot">' + loots + '</ul></section>' : '') +
      '<div class="rw-summary">' +
      (pool || monsH ? '<section><h3 class="rw-h">经验增加</h3>' +
        (pool ? '<div class="rw-pool"><img src="images/items/exp.png" alt=""><b>经验背包</b><strong class="rw-num" data-n="' + pool + '">+' + fmt(pool) + ' 经验</strong></div>' : '') +
        (monsH ? '<ul class="rw-mons" aria-label="出战精灵">' + monsH + '</ul>' : '') + '</section>' : '') +
      tasks + '</div>' +
      (notes && (win || tasks) && (loots || pool || monsH || tasks) ? '<details class="rw-details"><summary>结算明细</summary>' + notes + '</details>' : notes) +
      (!loots && !pool && !monsH && !notes && !tasks ? '<p class="hint">本场没有获得战利品或经验。</p>' : '') +
      '</div><footer class="soc-foot"><button type="button" class="btn primary" data-rewok="1">确定</button></footer>' +
      '<aside id="rw-loot-detail" class="rw-loot-detail" aria-label="战利品详情" hidden><button type="button" class="btn ghost rw-loot-close" data-rwdetail-close aria-label="关闭战利品详情" hidden>×</button><div data-rwdetail-content></div></aside></section>';
    document.body.appendChild(d);
    if (win || loots || pool || monsH) HSREWARD.reveal(d, '.rw-loot > li, .rw-pool, .rw-mon, .rw-quests li, .rw-body > .rw-rows li', rewAnimateXP);
    rewLootEvents(d);
    d.querySelector('[data-rewok]').focus({ preventScroll: true });
  }
  function rewAnimateXP(row, animate) {
    var pn = row.querySelector('.rw-num'), bar = row.querySelector('.rw-bar');
    if (pn && animate) {
      var tgt = +pn.dataset.n, t0 = performance.now();
      function tick(now) {
        if (!pn.isConnected) return;
        var k = Math.min(1, (now - t0) / 500);
        pn.textContent = '+' + fmt(Math.round(tgt * (1 - Math.pow(1 - k, 3)))) + ' 经验';
        if (k < 1) requestAnimationFrame(tick);
      }
      tick(t0);
    }
    if (bar) {
      var i = bar.querySelector('i'), f1 = +bar.dataset.f1, up = +bar.dataset.up, step = 0;
      if (!animate) { i.style.width = (f1 * 100) + '%'; return; }
      var next = function () {
        if (!bar.isConnected) return;
        if (step < up) { step++; i.style.transition = 'width .45s ease-in'; i.style.width = '100%'; setTimeout(function () { i.style.transition = 'none'; i.style.width = '0%'; void i.offsetWidth; next(); }, 480); }
        else { i.style.transition = 'width .7s ease-out'; i.style.width = (f1 * 100) + '%'; }
      };
      setTimeout(next, 70);
    }
  }
  rewWrap();
  /* 保存后比较余额，在共用面板展示没有专用结算的奖励。 */
  var IG = { snap: null, acc: null, timer: 0 };
  function igSnap() {
    var base = acc.baseInv || {};
    return { it: Object.assign({}, acc.items), wallet: rewBalances(), deco: Object.assign({}, base.deco), rooms: Object.assign({}, base.rooms),
      wear: Object.assign({}, acc.wardrobeFound), titles: (acc.titles || []).slice() };
  }
  function igSeen() { if (ready()) { IG.snap = igSnap(); IG.acc = acc; } }
  function igSoon() {
    if (!IG || IG.timer) return;
    IG.timer = setTimeout(function () { IG.timer = 0; igCheck(); }, 0);
  }
  function igCheck() {
    if (!ready()) { IG.snap = null; return; }
    if (!IG.snap || IG.acc !== acc) { if ($('ig-dlg')) $('ig-dlg').remove(); igSeen(); return; }
    if (ex.fighting || !$('battle').hidden || REW.capture || $('rew-dlg') || $('highland-result') ||
        document.body.classList.contains('story-fight')) { igSeen(); return; }
    if ($('ig-dlg') || document.querySelector('dialog[open]')) return;
    var cur = igSnap(), old = IG.snap, rows = [];
    function row(name, icon, n, stock) {
      if (!name || !(n > 0)) return;
      rows.push('<li class="ig-row"><span class="ig-ic">' + icon + '</span><b>' + esc(name) + '</b><em>×' + fmt(n) +
        '</em>' + (stock == null ? '' : '<small>持有 ' + fmt(stock) + '</small>') + '</li>');
    }
    Object.keys(cur.it).forEach(function (k) { row(itemName(k), storageIcon(k), cur.it[k] - (old.it[k] || 0), cur.it[k]); });
    Object.keys(cur.wallet).forEach(function (k) {
      row(k === 'exp' ? '经验背包' : REW_CURRENCIES[k][0], H.itemIcon(k), (cur.wallet[k] || 0) - (old.wallet[k] || 0));
    });
    Object.keys(cur.deco).forEach(function (k) {
      var item = TX.D.BASE_DECO[k];
      if (item) row(item.n, '<img src="' + DECO_IMG[k] + '" alt="">', cur.deco[k] - (old.deco[k] || 0));
    });
    Object.keys(cur.rooms).forEach(function (k) {
      if (cur.rooms[k] && !old.rooms[k] && BASE_UI[k] && TX.D.BASE_ROOMS[k]) row(TX.D.BASE_ROOMS[k].n, '<img src="' + BASE_UI[k].img + '" alt="">', 1);
    });
    Object.keys(cur.wear).forEach(function (k) {
      var piece = WARDROBE.ITEMS.find(function (item) { return item.id === k; });
      if (piece && cur.wear[k] && !old.wear[k]) {
        var src = piece.thumb ? ITEM_IMG[piece.thumb] : 'images/wardrobe/icon-' + piece.icon + '.webp';
        row(piece.name, src ? '<img src="' + src + '" alt="">' : '👕', 1);
      }
    });
    cur.titles.forEach(function (k) { if (old.titles.indexOf(k) < 0) row(titleName(k), H.itemIcon('merit'), 1); });
    IG.snap = cur;
    if (!rows.length) return;
    var prev = document.activeElement;
    var d = document.createElement('div'); d.className = 'soc-dlg rew-dlg ig-dlg'; d.id = 'ig-dlg';
    d.innerHTML = '<div class="soc-box rew-box" role="dialog" aria-modal="true" aria-label="本次获得"><span class="tape l"></span><span class="tape r"></span><h2>本次获得</h2>' +
      '<ul class="rw-rows ig-rows">' + rows.join('') + '</ul>' +
      '<div class="soc-foot"><button type="button" class="btn primary" data-igok="1">确定</button></div></div>';
    function close() { d.remove(); if (prev && prev.isConnected) prev.focus({ preventScroll:true }); igSoon(); }
    document.body.appendChild(d);
    HSREWARD.reveal(d, '.ig-row');
    d.querySelector('[data-igok]').focus({ preventScroll:true });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-igok]')) close(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  }
  igSeen();
  document.addEventListener('close', igSoon, true);   // 原生弹窗退出顶层后再展示共用面板。
  /* ---------- 全服挑战进度（2026-10-17）：星球挑战页、先驱之塔页下方，服务器见 server/chalboard.js ---------- */
  var CB = {};
  function cbFetch(k) {
    var C = CB[k] || (CB[k] = { data: null, at: 0, busy: false });
    if (!pwOnline() || C.busy || (C.data && Date.now() - C.at < 30000)) return;
    C.busy = true;
    CLOUD.api('GET', '/api/chalboard?k=' + k).then(function (r) { C.busy = false; if (r._code === 200) { C.data = r; C.at = Date.now(); var el = $('cb-' + k); if (el) { if (el.closest('.planet-panel')) renderField(); else el.innerHTML = cbInner(k); } } })
      .catch(function () { C.busy = false; });
  }
  function cbVal(k, r) { return k === 'tower' ? (r.s ? '通关 ' + r.s + ' 次' : '最高第 ' + r.v + ' 层') : '第 ' + r.v + ' 关 · ★' + r.s; }
  function cbInner(k) {
    var h = '<h4>全服挑战进度</h4>';
    if (!pwOnline()) return h + '<p class="hint">联网登录后，可以看到全服船员的挑战进度。</p>';
    var d = CB[k] && CB[k].data; if (!d) return h + '<p class="hint">正在读取……</p>';
    if (!d.players) return h + '<p class="hint">还没有船员开始挑战。来做第一个吧！</p>';
    var mx = Math.max.apply(null, d.buckets.map(function (b) { return b.n; }).concat([1]));
    return h + '<p class="hint">共 ' + d.players + ' 位船员参与' + (d.me ? '，你排第 <b>' + d.me.rank + '</b> 名（' + cbVal(k, d.me) + '）' : '') + '。' + (k === 'tower' ? '按通关次数、最高层数排名。' : '按最远关卡、星数排名。') + '</p>' +
      '<ul class="cb-bars">' + d.buckets.map(function (b) { return '<li><span>' + esc(b.label) + '</span><i><em style="width:' + (b.n / mx * 100).toFixed(1) + '%"></em></i><b>' + b.n + ' 人</b></li>'; }).join('') + '</ul>' +
      '<ol class="cb-top">' + d.top.map(function (r, i) { return '<li class="' + (d.me && r.user === d.me.user ? 'me' : '') + '"><span class="cb-rk">' + (i + 1) + '</span><span class="cb-nm">' + esc(r.name) + '</span><span class="cb-v">' + cbVal(k, r) + '</span></li>'; }).join('') + '</ol>';
  }
  function cbHTML(k) { setTimeout(function () { cbFetch(k); }, 0); return '<article class="cb-card" id="cb-' + k + '">' + cbInner(k) + '</article>'; }
  /* ---------- 先驱之塔（2026-10-17） ----------
   * 星球列表里排在荆楚号后面，读完第五段「降临芙罗拉」后开放。共 60 层，从下往上一层一层打。
   * 第 1、11、21、31、41、51 层自动存档；挑战失败（或中途退出）回到最近的存档点。
   * 第 1~59 层：玩家能获得的各种精灵，LV40 → LV80，每层 1~3 只，体力偏高，各带 1~2 个特性（逢 10 的层是 1 只更强的守层者）。
   * 第 60 层：死神「帕努托尔」LV80、体力 10000，【不朽】【肃穆】【死神】。击败后：称号「死神」、死神代币（一个账号最多 3 颗）、大量经验和代币，回到第 1 层。
   * 每天从塔里最多拿 150000 经验、1000 先驱代币（正好是通关两次的量）。
   * 存档：acc.tower = { f 当前层, cp 存档点, best 最高通过层, clears 通关次数, death 已获得的死神代币, tok 先驱代币, day: { d, exp, tok } } */
  // 先驱之塔的规则（层数、对手、奖励）在 js/engine/pve.js，服务器和本机共用（2026-10-24）
  var TOWER = PVE.TOWER, twLv = PVE.twLv, twExp = PVE.twExp, twTok = PVE.twTok, twFloor = PVE.twFloor;
  var TW_SHOP = TX.D.TW_SHOP;   // 商品和价格在 js/engine/tx.js
  function twRec() { return TX.twRec(acc, Date.now()); }
  function twExp0(f) { return f >= TOWER.top ? 16000 : 400 + 20 * f; }   // 调整前（补偿邮件用）
  function twTok0(f) { return f >= TOWER.top ? 232 : 2 + Math.floor(f / 10); }
  function fxNames(fx) { return BOSS_FX.filter(function (x) { return fx[x.k]; }).map(function (x) { return x; }); }
  function towerSvg() {
    return '<svg viewBox="0 0 120 120" aria-hidden="true"><path d="M60 8 L72 30 H48 Z" fill="#c42f3a" stroke="#23222b" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="46" y="30" width="28" height="78" fill="#e6eaf0" stroke="#23222b" stroke-width="3"/>' +
      [40, 54, 68, 82, 96].map(function (y) { return '<rect x="55" y="' + y + '" width="10" height="7" rx="2" fill="#f2c46b" stroke="#23222b" stroke-width="2"/>'; }).join('') +
      '<path d="M34 108 H86" stroke="#23222b" stroke-width="4" stroke-linecap="round"/></svg>';
  }
  function towerPage() {
    var T = twRec(), tab = ex.twTab === 'shop' ? 'shop' : 'climb';
    var head = '<div class="tw-head"><div class="tw-stat"><b>第 ' + T.f + ' 层</b><span>当前</span></div><div class="tw-stat"><b>第 ' + T.cp + ' 层</b><span>存档点</span></div><div class="tw-stat"><b>' + T.clears + '</b><span>通关次数</span></div>' +
      '<div class="tw-stat"><b>' + fmt(T.tok) + '</b><span>先驱代币</span></div><div class="tw-stat"><b>' + (acc.items.deathTok || 0) + '</b><span>死神代币</span></div></div>' +
      '<p class="hint tw-day">今天从先驱之塔获得：累积经验 ' + fmt(T.day.exp) + ' / ' + fmt(TOWER.dayExp) + '，先驱代币 ' + T.day.tok + ' / ' + TOWER.dayTok + '（北京时间 0 点重置）</p>' +
      '<div class="fparts" role="tablist"><button type="button" role="tab" class="tab' + (tab === 'climb' ? ' on' : '') + '" data-twtab="climb">挑战</button><button type="button" role="tab" class="tab' + (tab === 'shop' ? ' on' : '') + '" data-twtab="shop">代币商店</button></div>';
    return '<div class="tw-wrap">' + head + (tab === 'shop' ? towerShop(T) : towerClimb(T)) + '</div>';
  }
  function towerClimb(T) {
    var ladder = '<ol class="tw-ladder">';
    for (var f = TOWER.top; f >= 1; f--) {
      var cls = f < T.f ? 'done' : f === T.f ? 'cur' : 'lock';
      ladder += '<li class="tw-fl ' + cls + (f === TOWER.top ? ' top' : '') + (f % 10 === 0 && f < TOWER.top ? ' gate' : '') + '" title="第 ' + f + ' 层' + (TOWER.cps.indexOf(f) >= 0 ? '（存档点）' : '') + '">' + (TOWER.cps.indexOf(f) >= 0 ? '<i class="tw-cp" aria-hidden="true">⚑</i>' : '') + (f === TOWER.top ? '☠' : f) + '</li>';
    }
    ladder += '</ol>';
    var F = twFloor(T.f), team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
    if (F.boss && (!ex.twPick || !team.some(function (m) { return m.u === ex.twPick; }))) ex.twPick = team.length ? team[0].u : null;
    var foes = F.foes.map(function (x) {
      var fm = form({ sid: x.sid, lv: x.lv }), k = wildKnown(x.sid) || F.boss;
      return '<li class="tw-foe"><img src="' + fm.img + '" alt=""><div><b>' + (F.boss ? '死神 · ' : '') + esc(fm.name) + '</b><small>LV' + x.lv + ' · 体力 ' + fmt(x.hp) + '</small><div class="tw-fx">' +
        fxNames(x.fx).map(function (z) { return '<span class="chip boss-diff" title="' + esc(z.d({ boss: x.fx, hp: x.hp })) + '">' + bossFxName(z, { boss: x.fx, hp: x.hp }) + '</span>'; }).join('') + '</div>' +
        '<ul class="tw-fxd">' + fxNames(x.fx).map(function (z) { return '<li><b>【' + bossFxName(z, { boss: x.fx, hp: x.hp }) + '】</b>' + esc(z.d({ boss: x.fx, hp: x.hp })) + '</li>'; }).join('') + '</ul></div></li>';
    }).join('');
    var ge = Math.min(twExp(T.f), Math.max(0, TOWER.dayExp - T.day.exp)), gt = Math.min(twTok(T.f), Math.max(0, TOWER.dayTok - T.day.tok));
    var teamHTML = F.boss ? '<h4>出战精灵 <span class="hint">【肃穆】只能派一只精灵单挑，点一下选择</span></h4><div class="ch-mons">' + team.map(function (m) { var f = form(m), on = m.u === ex.twPick; return '<button type="button" class="ch-mon' + (on ? ' on' : '') + '" data-twpick="' + m.u + '" aria-pressed="' + on + '"><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>LV' + m.lv + '</small></button>'; }).join('') + '</div>'
      : '<p class="hint">使用当前的出战配队（' + tName(acc.active) + '，' + team.length + ' 只）。战斗中可以使用补药。</p>';
    return '<div class="tw-cols">' + ladder + '<article class="tw-detail"><span class="tape r"></span><span class="sc-tag">' + (F.boss ? '塔顶 · 第 60 层' : F.gate ? '第 ' + T.f + ' 层 · 守层者' : '第 ' + T.f + ' 层') + '</span>' +
      '<h3>' + (F.boss ? '死神「帕努托尔」' : '第 ' + T.f + ' 层') + '</h3><ul class="tw-foes">' + foes + '</ul>' +
      '<p class="ch-rw"><b>通过奖励</b>　<span class="chip">累积经验 ×' + fmt(twExp(T.f)) + '</span> <span class="chip">先驱代币 ×' + twTok(T.f) + '</span>' + (F.boss ? ' <span class="chip">死神代币 ×1（' + T.death + ' / ' + TOWER.deathMax + '）</span> <span class="chip">称号「死神」</span>' : '') +
      (ge < twExp(T.f) || gt < twTok(T.f) ? '<span class="hint">（今天的塔内奖励快到上限了：这一层实际只能拿到经验 ×' + fmt(ge) + '、代币 ×' + gt + '）</span>' : '') + '</p>' +
      teamHTML +
      '<div class="ch-go"><button type="button" class="btn primary" data-twgo="1"' + (team.length ? '' : ' disabled') + '>挑战第 ' + T.f + ' 层</button><span class="hint">第 1、11、21、31、41、51 层自动存档；挑战失败或中途退出，会回到存档点第 ' + T.cp + ' 层。' + (F.boss ? '击败死神后回到第 1 层。' : '') + '</span></div></article></div>' + cbHTML('tower');
  }
  function towerShop(T) {
    return '<p class="hint">用先驱代币兑换道具。性格在这个世界里格外珍稀，所以性格胶囊很贵。</p><div class="tw-shop">' + TW_SHOP.map(function (x, i) {
      var it = USE_ITEMS[x.k] || MATS[x.k] || ITEMS[x.k], ok = T.tok >= x.cost && (!x.death || (acc.items.deathTok || 0) >= x.death);
      return '<article class="tw-item"><b>' + itemName(x.k) + '</b><p class="hint">' + esc(it ? it.sd || it.d : '') + '</p><p class="tw-cost">' + fmt(x.cost) + ' 先驱代币' + (x.death ? ' + ' + x.death + ' 死神代币' : '') + '</p>' +
        '<button type="button" class="btn' + (ok ? ' primary' : '') + '" data-twbuy="' + i + '"' + (ok ? '' : ' disabled') + '>兑换</button>' + (acc.items[x.k] ? '<span class="hint">已有 ' + acc.items[x.k] + '</span>' : '') + '</article>';
    }).join('') + '</div>';
  }
  // 先驱之塔（2026-10-19）：开战前先确认阵容
  function twConfirm() {
    var T = twRec(), F = twFloor(T.f), team = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!team.length) return;
    team = F.boss ? [mon(ex.twPick) || team[0]] : team.slice(0, TEAM_SIZE);
    var d = document.createElement('div'); d.className = 'soc-dlg';
    d.innerHTML = '<div class="soc-box tw-confirm" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span><span class="step">先驱之塔 · ' + (F.boss ? '第 60 层 · 死神' : '第 ' + T.f + ' 层') + '</span><h2>确认出战阵容</h2>' +
      '<p class="hint">' + (F.boss ? '塔顶只能派 1 只精灵。' : '当前出战配队（' + tName(acc.active) + '），按顺序出场，第 1 只首发。') + '失败或中途退出会回到最近的存档点。</p>' +
      '<div class="twc-team">' + team.map(function (m, i) { var f = form(m); return '<div class="twc-mon"><span class="me-no">' + (i + 1) + '</span><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>LV' + m.lv + '</small></div>'; }).join('') + '</div>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-twc="team">调整配队</button><button type="button" class="btn ghost" data-twc="x">取消</button><button type="button" class="btn primary" data-twc="go">开战</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-twc]');
      if (e.target === d || (b && b.dataset.twc === 'x')) { d.remove(); return; }
      if (!b) return;
      d.remove();
      if (b.dataset.twc === 'go') startTower(); else go('bag');
    });
  }
  // 用服务器网址玩时，先驱之塔由服务器开打和结算（server/pve.js）；本地双击打开时在本机结算（下面的 startTower）
  var twBusy = false;
  function startTower() {
    if (!srvMode()) return startTowerLocal();
    pveRemote('tower', { pick: ex.twPick }, { back: '先驱之塔' }, function (e, res) {
      var msg = [];
      if (e) {
        var r = e.rep, f = r.f;
        dailyHit('pve');
        if (r.res === 'win') {
          msg.push('先驱之塔第 ' + f + ' 层通过！' + (r.ge || r.gt ? '获得累积经验 ×' + fmt(r.ge) + '、先驱代币 ×' + r.gt + (r.ge < twExp(f) || r.gt < twTok(f) ? '（已到今天的塔内奖励上限）' : '') + '。' : '今天从先驱之塔获得的奖励已经到上限了。'));
          if (r.boss) { msg.push(r.death ? '获得「死神代币」×1（' + r.T.death + ' / ' + TOWER.deathMax + '）。' : '死神代币已经拿满 ' + TOWER.deathMax + ' 颗了。'); msg.push('塔顶的光芒把你送回了第 1 层。'); }
          else if (r.cp) msg.push('到达第 ' + r.T.f + ' 层，进度已自动存档。');
        } else msg.push((r.quit ? '退出了挑战' : '挑战失败了') + '……回到存档点第 ' + r.T.cp + ' 层。');
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了，塔的进度没有变化。');
      bossBack('sites', function () { ex.planet = 'tower'; ex.twTab = 'climb'; });
      renderExplore();
      if (msg.length) toast(msg.join(''));
    });
  }
  function startTowerLocal() {
    var T = twRec(), f = T.f, F = twFloor(f);
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!team.length) return;
    team = F.boss ? [mon(ex.twPick) || team[0]] : team.slice(0, TEAM_SIZE);
    var p = team.map(storyMon);
    var a = F.foes.map(function (x) { seeMon(x.sid, x.lv); var fm = form({ sid: x.sid, lv: x.lv }); return { id: x.sid, lv: x.lv, moves: F.boss ? defaultMoves(x.sid, x.lv) : foeMoves(x.sid, x.lv), nick: (F.boss ? '死神 · ' : '') + fm.name, img: fm.img, maxhp: x.hp, boss: JSON.parse(JSON.stringify(x.fx)) }; });
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: 'tower', p: p, a: a, foe: '先驱之塔', diff: F.boss ? '第 60 层 · 死神' : '第 ' + f + ' 层', bgm: F.boss ? 'boss3' : 'stage', items: invCopy(), onItem: useInv, back: '先驱之塔',
      onEnd: function (res, seen, downs, quit) {
        var msg = [];
        dailyHit('pve');
        if (res === 'win') {
          var ge = Math.min(twExp(f), Math.max(0, TOWER.dayExp - T.day.exp)), gt = Math.min(twTok(f), Math.max(0, TOWER.dayTok - T.day.tok));
          T.day.exp += ge; T.day.tok += gt; earn('tower', f, { exp: ge, twTok: gt }); T.best = Math.max(T.best, f);
          msg.push('先驱之塔第 ' + f + ' 层通过！' + (ge || gt ? '获得累积经验 ×' + fmt(ge) + '、先驱代币 ×' + gt + (ge < twExp(f) || gt < twTok(f) ? '（已到今天的塔内奖励上限）' : '') + '。' : '今天从先驱之塔获得的奖励已经到上限了。'));
          if (F.boss) {
            T.clears++;
            if (T.death < TOWER.deathMax) { T.death++; earn('towerDeath', T.death, { items: { deathTok: 1 } }); msg.push('获得「死神代币」×1（' + T.death + ' / ' + TOWER.deathMax + '）。'); } else msg.push('死神代币已经拿满 ' + TOWER.deathMax + ' 颗了。');
            T.f = 1; T.cp = 1; msg.push('塔顶的光芒把你送回了第 1 层。');
          } else { T.f = f + 1; if (TOWER.cps.indexOf(T.f) >= 0) { T.cp = T.f; msg.push('到达第 ' + T.f + ' 层，进度已自动存档。'); } }
        } else { T.f = T.cp; msg.push((quit ? '退出了挑战' : '挑战失败了') + '……回到存档点第 ' + T.cp + ' 层。'); }
        msg = msg.concat(battleRewards(team, seen, downs));
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = 'sites'; ex.planet = 'tower'; ex.twTab = 'climb';
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg.length) toast(msg.join(''));
      } });
  }
  function towerClick(b) {
    if (b.dataset.twtab) { ex.twTab = b.dataset.twtab; renderExplore(); return true; }
    if (b.dataset.twpick) { ex.twPick = +b.dataset.twpick; renderExplore(); return true; }
    if (b.dataset.twgo) { twConfirm(); return true; }
    if (b.dataset.twbuy != null && b.dataset.twbuy !== undefined) {
      var T = twRec(), x = TW_SHOP[+b.dataset.twbuy]; if (!x) return true;
      if (T.tok < x.cost || (x.death && (acc.items.deathTok || 0) < x.death)) { toast('代币不够。'); return true; }
      txRun('tower', { i: +b.dataset.twbuy }, function () {
        renderExplore();
        toast('兑换了「' + itemName(x.k) + '」，已放入储存箱。' + (x.k === 'e_pluto' ? '放进神农架 · 精灵保育仓就能孵化。' : ''));
      });
      return true;
    }
    return false;
  }
  // 其他星球的探索页（只有捕捉）
  function wildPage(P) {
    var regs = regionsOf(P.id);
    var stIds = P.storyIds || P.sites || [], hasStory = stIds.length > 0, ST = hasStory ? storyTabs(stIds) : null;
    var hasChal = !!CHAL[P.id], part = ex.fpart === 'task' ? 'task' : ex.fpart === 'story' && hasStory ? 'story' : ex.fpart === 'challenge' && hasChal ? 'challenge' : 'catch';
    var head = '<div class="flora-hero"><span class="tape l"></span>' + (P.img ? planetImg(P, 150) : planetSvgC(P, 150)) + '<div><h3 style="color:' + P.color[1] + '">' + P.name + ' <span class="chip ptype">' + P.ptype + '</span></h3><p class="hint">' + P.d + (P.img ? '' : '星球立绘还在绘制中，这里先用示意图。') + '</p>' +
      '<div class="fparts" role="tablist">' + (hasStory ? '<button type="button" role="tab" class="tab' + (part === 'story' ? ' on' : '') + '" data-fpart="story" aria-selected="' + (part === 'story') + '">剧情' + (ST.any ? '<i class="q-badge">!</i>' : '') + '</button>' : '') +
      (hasChal ? '<button type="button" role="tab" class="tab' + (part === 'challenge' ? ' on' : '') + '" data-fpart="challenge" aria-selected="' + (part === 'challenge') + '">挑战</button>' : '') +
      '<button type="button" role="tab" class="tab' + (part === 'catch' ? ' on' : '') + '" data-fpart="catch" aria-selected="' + (part === 'catch') + '">探索</button>' + taskTab(P.id, part) + '</div></div></div>';
    if (part === 'task') return head + planetTasks(P.id);
    if (part === 'challenge') return head + chalPage(P.id);
    if (part === 'story') return head + ST.html(P.storyEmpty);
    var cards = regs.map(function (R) {
      var bgs = (R.bgs || []).filter(function (k) { return BG[k]; });
      return '<article class="region"><div class="rg-art">' + (bgs.length ? '<img src="' + BG[bgs[0]] + '" alt="' + R.name + '">' : regionArt(R.id)) + '</div><div class="rg-txt"><h4>' + R.name + ' <small>' + R.en + '</small></h4><p class="hint">' + R.d + '</p>' +
        '<button type="button" class="btn primary" data-field="' + R.id + '">进入' + R.name + '</button></div></article>';
    }).join('');
    var list = [];
    var seenSid = {};   // 同一种精灵在几个区域都有时，合成一条，「出现」里列出各个区域
    regs.forEach(function (R) { (WILD[R.pool] || []).forEach(function (w) {
      if (seenSid[w.sid]) return; seenSid[w.sid] = 1;
      var k = wildKnown(w.sid), f = form({ sid: w.sid, lv: w.lv[0] }), sid_ = w.sid;
      var where = []; regs.forEach(function (R2) { (WILD[R2.pool] || []).forEach(function (x) { if (x.sid === w.sid) where.push(x.bait ? R2.name + '（放了一碗饭的场景）' + Math.round(RICE.chance * 100) + '%' : R2.name + ' ' + x.w + '%'); }); });
      list.push('<li class="wl ' + (k || 'unk') + '">' + (k ? '<img src="' + f.img + '" alt="">' : silTag(sid_, f.stage)) + '<span><b>' + (k ? esc(f.name) : '？？？') + '</b>' + (w.rare ? '<span class="chip rare">稀有</span>' : '') +
        '<small>LV' + (w.lv[0] === w.lv[1] ? w.lv[0] + '（固定）' : w.lv[0] + '–' + w.lv[1]) + ' · 捕捉率' + w.tag + '</small><small>出现：' + where.join(' · ') + '</small>' +
        '<small class="wk">' + (k === 'own' ? '已捕捉' : k === 'seen' ? '见过 · 未捕捉' : '未遇见') + '</small></span></li>');
    }); });
    regs.forEach(function (R) { (R.bgs || []).forEach(function (bk) { ((typeof WILD_SCENE !== 'undefined' && WILD_SCENE[bk]) || []).forEach(function (w) {   // 只在某个场景出现的精灵
      if (seenSid[w.sid]) return; seenSid[w.sid] = 1;
      var tot = (WILD[R.pool] || []).reduce(function (a, x) { return a + x.w; }, 0), pct = Math.round(w.w / (tot + w.w) * 100);
      var k = wildKnown(w.sid), f = form({ sid: w.sid, lv: w.lv[0] });
      list.push('<li class="wl ' + (k || 'unk') + '">' + (k ? '<img src="' + f.img + '" alt="">' : silTag(w.sid, f.stage)) + '<span><b>' + (k ? esc(f.name) : '？？？') + '</b>' + (w.rare ? '<span class="chip rare">稀有</span>' : '') +
        '<small>LV' + (w.lv[0] === w.lv[1] ? w.lv[0] + '（固定）' : w.lv[0] + '–' + w.lv[1]) + ' · 捕捉率' + w.tag + '</small><small>出现：' + R.name + ' · ' + (BG_NAME[bk] || '某个场景') + ' ' + pct + '%</small>' +
        '<small class="wk">' + (k === 'own' ? '已捕捉' : k === 'seen' ? '见过 · 未捕捉' : '未遇见') + '</small></span></li>');
    }); }); });
    return head + invLine() + '<div class="regions">' + cards + '</div>' +
      '<div class="wild-list"><h4>' + P.name + '的野生精灵</h4><ul>' + list.join('') + '</ul><p class="hint">进入区域后，精灵会在场景里走动，点中哪只就和哪只对战。捕捉、经验和学习力的规则和芙罗拉星一样。</p></div>';
  }

  /* ---------- 星球任务：每颗星球的专属任务 ---------- */
  // 芙罗拉星 · 祛除瘴气：任务完成前，在芙罗拉星作战有 10% 概率遇到瘴气精灵（自带 5 层瘴气，无法捕捉），击败它们累计计数
  var PURGE = PVE.PURGE;
  var PURGE_OLD = { 1: 300, 5: 1000, 10: 2000, 20: 4000, 30: 12000 };   // ×10 之前（补差额用）
  function purgeRec() { if (!acc.purge) acc.purge = { n: 0, got: {} }; return acc.purge; }
  function purgeActive() { return prog('flora1').done && purgeRec().n < PURGE.goal; }
  function purgeHit() {
    var P = purgeRec(), out = []; P.n++;
    out.push('祛除了一只瘴气精灵（' + P.n + ' / ' + PURGE.goal + '）。');
    PURGE.steps.forEach(function (s) {
      if (P.n >= s.n && !P.got[s.n]) {
        P.got[s.n] = Date.now(); earn('purge', s.n, { exp: s.exp });
        out.push('星球任务「祛除瘴气」：累计击败 ' + s.n + ' 只，经验背包 +' + fmt(s.exp) + '。');
        if (s.title) { if (acc.titles.indexOf(s.title) < 0) acc.titles.push(s.title); out.push('任务完成！获得称号「' + titleName(s.title) + '」，芙罗拉星的瘴气被彻底祛除了。'); renderTitle(); }
      }
    });
    save(); return out;
  }
  function planetTaskList(pid) { return pid === 'flora' ? ['purge', 'war'] : pid === 'kamble' ? ['kbw'] : []; }
  function taskTab(pid, part) {
    var n = pid === 'flora' && prog('flora1').done && purgeRec().n < PURGE.goal ? 1 : pid === 'kamble' && kbwOpenC() && (acc.kbwK | 0) < KBW.need ? 1 : 0;
    return '<button type="button" role="tab" class="tab' + (part === 'task' ? ' on' : '') + '" data-fpart="task" aria-selected="' + (part === 'task') + '">星球任务' + (n ? '<i class="q-badge">' + n + '</i>' : '') + '</button>';
  }
  function planetTasks(pid) {
    if (pid === 'kamble') return kbwCardHTML('task');
    if (!planetTaskList(pid).length) return '<div class="fl-soon"><span class="tape r"></span><b>星球任务</b><p>这颗星球暂时还没有专属任务。</p><p class="hint">敬请期待。</p></div>';
    var P = purgeRec(), open = prog('flora1').done, done = P.n >= PURGE.goal;
    var steps = PURGE.steps.map(function (s) {
      var got = P.got[s.n];
      return '<li class="pt-step' + (got ? ' got' : '') + '"><span class="pt-n">' + s.n + ' 只</span><span>经验背包 +' + fmt(s.exp) + (s.title ? '，称号「' + titleName(s.title) + '」' : '') + '</span><span class="pt-st">' + (got ? '已获得' : P.n + ' / ' + s.n) + '</span></li>';
    }).join('');
    return '<article class="pt-card"><span class="tape l"></span><span class="chip log-tag">剧情任务</span><h3>祛除瘴气</h3>' +
      '<p>盐碱地的瘴气正慢慢渗进丛林和草甸，有些野生精灵已经被侵染了。击败这些瘴气精灵，就能把它们身上的瘴气祛除。</p>' +
      '<p class="hint">' + (done ? '任务已完成。' : !open ? '读完主线「降临芙罗拉」后开始。' : floraFallen() ? '芙罗拉星上的精灵已经被腐化了。在丛林、草甸击败这些腐化精灵，也能祛除它们身上的瘴气。' : '在芙罗拉星的丛林、草甸作战时，有 10% 的概率遇到瘴气精灵。它们自带 5 层瘴气，无法捕捉，只能击败。') + '</p>' +
      '<div class="pt-bar"><i style="width:' + Math.min(100, P.n / PURGE.goal * 100) + '%"></i><em>已祛除 ' + Math.min(P.n, PURGE.goal) + ' / ' + PURGE.goal + '</em></div>' +
      '<ol class="pt-steps">' + steps + '</ol>' +
      (open && !done ? '<p class="hint">打开「小地图」，选择丛林或草甸前往作战。</p><button type="button" class="btn primary" data-fpart="catch">打开小地图</button>' : '') + '</article>' +
      (pwOpen() ? pwCardHTML('task') : '<article class="pt-card pw-card locked"><span class="tape l"></span><span class="chip log-tag pw-tag">全服任务</span><h3>瘴气驱逐战</h3><p class="hint">完成目前的主线（第十段）后解锁。</p></article>');
  }

  /* ---------- 瘴气驱逐战（芙罗拉星 · 全服共享进度的星球任务，2026-10-17） ----------
   * 完成目前主线的最后一段（第十段 · 瘴气之源）后开放。服务器见 server/purgewar.js。
   * 在芙罗拉星野外击败腐化精灵：自己经验背包 +1000，全服击破 +1。
   * 全服击破 10 / 50 / 100、之后每 50 只：贡献过（击破 ≥ 1）的船员各收到一封奖励邮件（经验、能量、芙罗拉玉、星砂、圣晶石，数额暂定） */
  var PW = { exp: 1000, cap: 50, data: null, at: 0, busy: false, err: '' };   // cap：每人每天最多计入 50 次击破（服务器同样限制）
  function pwDay() { var d = bjDay(); if (!acc.pwd || acc.pwd.d !== d) acc.pwd = { d: d, n: 0 }; return acc.pwd; }
  // 全服击破满 1000 后，每只的经验降到 1/4；每个账号的前 5 次仍按原来的给（不对玩家公布）
  function pwExpNow() { var d = PW.data; return d && d.total >= 1000 && (d.me || 0) >= 5 ? Math.floor(PW.exp / 4) : PW.exp; }
  function pwOpen() { return prog('flora6').done; }
  function miaK() { return Math.max(acc.miaK | 0, (PW.data && PW.data.me) | 0); }   // 本账号累计击败的瘴气污染精灵（驱逐战个人贡献也算）   // 芙罗拉星恢复以后，驱逐战在「瘴气污染的记录」里继续
  function pwOnline() { return !!(window.CLOUD && CLOUD.user && CLOUD.user()); }
  function pwMilestones(upTo) { var L = [10, 50, 100]; for (var m = 150; m <= upTo; m += 50) L.push(m); return L.filter(function (x) { return x <= upTo; }); }
  function pwNext(t) { if (t < 10) return 10; if (t < 50) return 50; if (t < 100) return 100; return (Math.floor(t / 50) + 1) * 50; }
  function pwPrev(t) { if (t < 10) return 0; if (t < 50) return 10; if (t < 100) return 50; return Math.floor(t / 50) * 50; }
  function pwReward(m) {
    if (m === 10) return { exp: 5000, energy: 1000, items: { floraJade: 20, g_sand: 24, g_core: 1 } };
    if (m === 50) return { exp: 15000, energy: 3000, items: { floraJade: 50, g_sand: 48, g_core: 2 } };
    if (m === 100) return { exp: 30000, energy: 5000, items: { floraJade: 100, g_sand: 96, g_core: 4 } };
    return { exp: 20000, energy: 4000, items: { floraJade: 60, g_sand: 48, g_core: 2 } };
  }
  function pwRwText(w) { return '累积经验 ×' + fmt(w.exp) + '、能量 ×' + fmt(w.energy) + '、' + Object.keys(w.items).map(function (k) { return itemName(k) + ' ×' + w.items[k]; }).join('、'); }
  function pwRec() { if (!acc.pw) acc.pw = { got: {} }; if (!acc.pw.got) acc.pw.got = {}; return acc.pw; }
  function pwApply(d) { PW.data = d; PW.at = Date.now(); PW.err = ''; pwClaim(); pwRedraw(); }
  function pwFetch(force) {
    if (!pwOpen() || !pwOnline() || PW.busy) return;
    if (!force && PW.data && Date.now() - PW.at < 30000) return;
    PW.busy = true;
    CLOUD.api('GET', '/api/purgewar').then(function (r) { PW.busy = false; if (r._code === 200) pwApply(r); else { PW.err = r.error || '读取失败'; pwRedraw(); } })
      .catch(function () { PW.busy = false; PW.err = '连不上服务器'; pwRedraw(); });
  }
  function pwHit() { if (!pwOnline()) return; CLOUD.api('POST', '/api/purgewar-hit', {}).then(function (r) { if (r._code === 200) pwApply(r); }).catch(function () {}); }
  // 全服达到里程碑：给贡献过的自己发奖励邮件（每个里程碑只发一次）
  function pwClaim() {   // 全服达到里程碑：奖励邮件由服务器投递
    var d = PW.data; if (!d || !(d.me > 0)) return;
    var got = (acc.pw && acc.pw.got) || {};
    if (pwMilestones(d.total).some(function (m) { return !got[m]; })) deliverMail(true);
  }
  function pwInner() {
    var d = PW.data, head = '<span class="tape l"></span><span class="tape r"></span><span class="chip log-tag pw-tag">全服任务</span><h3>瘴气驱逐战</h3>' +
      '<p>芙罗拉星已经被腐化。所有船员一起，在芙罗拉星的丛林、草甸击败腐化精灵：每击破一只，你的经验背包 +' + fmt(PW.exp) + '，全服进度 +1。每人每天最多计入 ' + PW.cap + ' 次。</p>';
    if (!pwOnline()) return head + '<p class="hint">瘴气驱逐战是全服任务，需要用服务器网址打开游戏并登录后才能参与。</p>';
    if (!d) return head + '<p class="hint">' + (PW.err ? esc(PW.err) : '正在读取全服进度……') + '</p>';
    var prev = pwPrev(d.total), next = pwNext(d.total), pct = Math.min(100, (d.total - prev) / (next - prev) * 100);
    var ms = [10, 50, 100].concat([150, 200, 250]).filter(function (m) { return m > d.total - 100; }).slice(0, 5);
    if (ms.indexOf(next) < 0) ms = [next, next + 50, next + 100];
    return head +
      '<div class="pw-big"><b class="pw-num">' + fmt(d.total) + '</b><span>全服已击破</span></div>' +
      '<div class="pw-bar"><i style="width:' + pct.toFixed(1) + '%"></i><em>' + d.total + ' / ' + next + ' · 下一个全服奖励</em></div>' +
      '<ol class="pw-ms">' + ms.map(function (m) { var ok = d.total >= m; return '<li class="' + (ok ? 'ok' : '') + '"><b>' + m + ' 只</b><span>' + pwRwText(pwReward(m)) + '</span><em>' + (ok ? (d.me > 0 ? '已发放' : '已达成') : '未达成') + '</em></li>'; }).join('') + '</ol>' +
      '<p class="hint">全服击破 10、50、100 只，之后每 50 只，所有击破过腐化精灵的船员都会收到一封奖励邮件。之后的奖励和 150 只的一样。</p>' +
      '<div class="pw-me"><span>你的贡献：<b>' + d.me + '</b> 只</span><span>今天：<b>' + Math.max(d.today || 0, pwDay().n) + '</b> / ' + PW.cap + '</span><span>参与船员：<b>' + d.players + '</b> 人</span></div>' +
      (d.top.length ? '<ol class="pw-top">' + d.top.map(function (x, i) { return '<li><span class="pw-rk">' + (i + 1) + '</span><span class="pw-nm">' + esc(x.name) + '</span><b>' + x.n + '</b></li>'; }).join('') + '</ol>' : '<p class="hint">还没有船员击破腐化精灵，来做第一个吧。</p>') +
      '<button type="button" class="btn primary" data-golog="flora-catch" data-fpart="catch">去芙罗拉星的丛林 / 草甸</button>';
  }
  function pwCardHTML(where) {
    if (!pwOpen()) return where === 'log' ? '<article class="log-card wide pw-card locked"><span class="tape l"></span><span class="chip log-tag pw-tag">全服任务</span><h3>瘴气驱逐战</h3><p class="hint">完成目前的主线（第十段 · 瘴气之源）后解锁。</p></article>' : '';
    setTimeout(function () { pwFetch(); }, 0);
    return '<article class="log-card wide pw-card" id="pw-card-' + where + '">' + pwInner() + '</article>';
  }
  function pwRedraw() { var map = false; ['log', 'task'].forEach(function (w) { var el = $('pw-card-' + w); if (el) { if (el.closest('.planet-panel')) map = true; else el.innerHTML = pwInner(); } }); if (map) renderField(); }
  setInterval(function () { if ($('pw-card-log') || $('pw-card-task')) pwFetch(); }, 30000);

  /* 芙罗拉玉：瘴气驱逐战开放后，芙罗拉星丛林、草甸的场景里每天有一定概率冒出来（每个场景每天最多一块，捡到 1~3 个） */
  // 每个星球的野外场景里每天刷新的特产（芙罗拉玉要等瘴气驱逐战开放）
  var GEM_SPOT = RW.GEM_SPOT;   // 每个星球的野外场景里每天刷新的特产（rewards.js）
  function jadeSpot(rid, scene) {
    var k = GEM_SPOT[rid]; if (!k || (k === 'floraJade' && !pwOpen())) return null;
    var g = seeded(bjDay() + ':jade:' + rid + ':' + scene + ':' + (acc.created || 0));
    return g() < 0.35 ? { x: 15 + Math.floor(g() * 66), y: 68 + Math.floor(g() * 16), n: 1 + Math.floor(g() * 3), k: k } : null;
  }
  function jadeRec() { var d = bjDay(); if (!acc.jade || acc.jade.d !== d) acc.jade = { d: d, got: {} }; return acc.jade; }
  function jadeHTML(rid, scene) {
    var J = jadeSpot(rid, scene); if (!J) return '';
    var got = !!jadeRec().got[rid + ':' + scene];
    return got ? '' : '<button type="button" class="wf-node wf-jade gem-' + J.k + '" data-jade="' + scene + '" style="left:' + J.x + '%;top:' + J.y + '%" title="' + itemName(J.k) + ' ×' + J.n + '" aria-label="捡起' + itemName(J.k) + ' ×' + J.n + '"><i class="wf-gem" aria-hidden="true"></i><span>' + itemName(J.k) + '</span></button>';
  }
  function jadeAt(scene) {
    var R = regionById(ex.region), J = R && jadeSpot(R.id, scene); if (!J) return;
    var rec = jadeRec(), key = R.id + ':' + scene; if (rec.got[key]) return;
    txRun('jade', { rid: R.id, scene: scene }, function (r) {   // 服务器结算（js/engine/world.js）
      toast('捡到了「' + itemName(r.k) + '」×' + r.n + '，已放入储存箱。' + (USE_ITEMS[r.k].sd || ''));
      var el = document.querySelector('#wf-scene [data-jade]'); if (el) el.remove();
    });
  }

  /* ---------- 神秘精灵：每天 16:00–24:00，切换场景时有 3% 概率出现（真身是 LV10 幽灵鱼） ---------- */
  var MYSTERY = PVE.MYSTERY;   // 规则在 js/engine/pve.js
  function mysteryTime() { return PVE.mysteryTime(Date.now()); }
  function mysteryRoll(where) {
    if (!ready() || ex.fighting || !mysteryTime() || $('mys')) return;
    if (srvMode()) {   // 出不出现、是不是异色由服务器掷（2026-10-25）
      CLOUD.api('POST', '/api/pve', { op: 'wild', kind: 'mystery' }).then(function (r) { var sp = r && r.ok && r.list[0]; if (sp && !ex.fighting && !$('mys')) mysteryShow(where, !!sp.shiny, sp.id); }).catch(function () {});
      return;
    }
    if (Math.random() >= MYSTERY.chance) return;
    mysteryShow(where, Math.random() < MYSTERY.shiny, null);
  }
  function mysteryShow(where, sh, sid) {
    var d = document.createElement('div'); d.id = 'mys'; d.className = 'mys'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '神秘精灵');
    d.dataset.where = where || '星际探索';
    if (sh) d.dataset.shiny = '1'; if (sid) d.dataset.sid = sid;
    d.innerHTML = '<div class="mys-box"><span class="tape l"></span><div class="mys-art"><img src="' + form({ sid: MYSTERY.sid, lv: MYSTERY.lv, shiny: sh }).img + '" alt=""></div><b>神秘精灵出现了！</b><p>一团忽明忽暗的影子从' + esc(d.dataset.where) + '的角落里飘了出来，正盯着你看。</p>' +
      '<div class="row"><button type="button" class="btn primary" data-mys="go">迎战</button><button type="button" class="btn" data-mys="no">放它离开</button></div></div>';
    document.body.appendChild(d);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-mys]'); if (!b) return;
    var d = $('mys'), where = d ? d.dataset.where : '星际探索', sh = !!(d && d.dataset.shiny), msid = d && d.dataset.sid; if (d) d.remove();
    if (b.dataset.mys === 'go' && srvMode()) { if (msid) startWildRemote({ id: +msid }, { sid: MYSTERY.sid, lv: MYSTERY.lv, back: where, where: '神秘精灵 · ' + where }); return; }
    if (b.dataset.mys === 'go') startWildBattle({ sid: MYSTERY.sid, lv: MYSTERY.lv, rate: MYSTERY.rate, shiny: sh, back: where, where: '神秘精灵 · ' + where, foe: '神秘精灵' });
    else toast('神秘的影子一闪，消失不见了。');
  });

  /* ---------- 排位赛季奖励：首次达到每个段位各奖励一次，达到铂金送 LV10 小月亮 ---------- */
  var SEASON = RANK_SEASON.id;
  // 2026-10-11 起段位奖励翻倍（RANK_RW_OLD 是翻倍前的标准，用来给之前领过的玩家算补发差额）
  var RANK_RW_OLD = RW.RANK_RW_OLD;   // 数额在 js/engine/rewards.js
  // 2026-10-11 起各段位额外送道具（之前已经领过的段位，差的道具用邮箱补发）
  // 段位不再发放加强装置和华为装置，这两种只能在冶炼坊合成。翡翠、钻石、星耀改为普通捕捉装置。
  var RANK_ITEMS = RW.RANK_ITEMS;
  var RANK_RW = RANK_RW_OLD.map(function (R, r) { return R && Object.assign(AWD.rankRwOf(r), { title: SEASON + '-' + r }); });
  function itemsText(o) { return o ? Object.keys(o).map(function (k) { return itemName(k) + ' ×' + o[k]; }).join('、') : ''; }
  function rankBest() { try { var r = JSON.parse(localStorage.getItem('hs-rank-v1') || 'null'); return r && r.season === RANK_SEASON.id ? Math.max(r.best || 0, r.r || 0) : 0; } catch (e) { return 0; } }
  function rankRec() { return acc.rankRw && acc.rankRw.season === SEASON && acc.rankRw.got ? acc.rankRw : { season: SEASON, got: {} }; }   // 只读：记录由服务器写（js/engine/award.js）
  var rankRwBusy = false;
  function checkRankRewards() {   // 服务器按它记的最高段位结算（交易 rankRw，js/engine/award.js）
    if (!ready() || rankRwBusy || !AWD.rankPending(acc, titleEnv().data).length) return;
    rankRwBusy = true;
    txRun('rankRw', {}, function (r) {
      rankRwBusy = false; var msg = [];
      (r.list || []).forEach(function (x) {
        var R = x.rw, line = '首次达到' + RANKS[x.r] + '段位：累积经验 +' + fmt(R.exp) + '，能量 +' + fmt(R.energy) + (R.items ? '，' + itemsText(R.items) : '');
        (x.gift || []).forEach(function (g) { var m = mon(g.u); if (m) line += '，并获得了 ' + form(m).name + ' LV' + m.lv + '！'; });
        msg.push(line + '。');
      });
      renderTop();
      if (msg.length) setTimeout(function () { toast('排位赛季奖励 · ' + msg.join('')); }, 500);
    }, function () { rankRwBusy = false; });
  }

  /* ---------- 邮箱 ----------
   * acc.mail：邮件列表（新的在前）；acc.mailSeen：已经投递过的邮件编号，删掉了也不会重发
   * 全服邮件写在 js/data/mail.js；按每个人情况算的补发，在这里用 sendMail() */
  var MAIL_MAX = 100;
  function dayStr() { return ACC.dayStr(Date.now()); }   // 北京时间的日期（2026-10-25 起和服务器一致）
  function mails() { if (!Array.isArray(acc.mail)) acc.mail = []; if (!acc.mailSeen) acc.mailSeen = {}; return acc.mail; }
  function hasAtt(a) { return !!(a && (a.exp || a.energy || a.merit || a.tokens || a.twTok || (a.items && Object.keys(a.items).length) || (a.mons && a.mons.length) || (a.deco && Object.keys(a.deco).length))); }
  function attList(a) {
    var r = []; if (!a) return r;
    if (a.exp) r.push('累积经验 ×' + fmt(a.exp)); if (a.energy) r.push('能量 ×' + fmt(a.energy)); if (a.merit) r.push('功勋点 ×' + fmt(a.merit)); if (a.tokens) r.push('竞技代币 ×' + fmt(a.tokens)); if (a.twTok) r.push('先驱代币 ×' + fmt(a.twTok));
    if (a.items) for (var k in a.items) r.push(itemName(k) + ' ×' + a.items[k]);
    (a.mons || []).forEach(function (g) { if (SPMAP[g.sid]) r.push((g.shiny ? '异色' : '') + form(g).name + ' LV' + g.lv); });
    for (var dk in a.deco || {}) if (TX.D.BASE_DECO[dk]) r.push('基地摆件「' + TX.D.BASE_DECO[dk].n + '」×' + a.deco[dk]);
    return r;
  }
  function sendMail(m) {
    var L = mails();
    if (m.id && acc.mailSeen[m.id]) return false;
    if (m.id) acc.mailSeen[m.id] = Date.now();
    L.unshift({ id: m.id || 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), date: m.date || dayStr(), from: m.from || '荆楚号舰务处',
      title: m.title, body: m.body || '', att: hasAtt(m.att) ? m.att : null, read: false, got: !hasAtt(m.att) });
    // 超过上限时，先删最旧的已读已领邮件
    while (L.length > MAIL_MAX) { var k = -1; for (var i = L.length - 1; i >= 0; i--) if (L[i].read && L[i].got) { k = i; break; } if (k < 0) break; L.splice(k, 1); }
    return true;
  }
  /* ---------- 离线经验与签到记录 ----------
   * 离线经验：距离上次在线超过 20 分钟再打开游戏，每离线 1 分钟给 6 点累积经验（游戏开着时每 2 分钟记一次在线时间）
   * 每日登录奖励已统一由签到日历发放，不再生成登录经验邮件 */
  var OFFLINE_GAP = 20 * 60000, OFFLINE_RATE = 6, OFFLINE_MAX_MIN = 3 * 24 * 60, onlineSeen = false;   // 离线经验最多算 3 天
  function dayNum(t) { return Math.floor((t + 8 * 3600e3) / 86400000); }
  function loginRewards() {   // 离线经验由服务器投递（deliverMail → 交易 mail sync），每日奖励通过签到领取
    if (!ready()) return;
    onlineSeen = true;
    deliverMail(true);
  }
  // 关页面时 visibilitychange 和 pagehide 会连着触发：几秒内已经记过就不再改，免得存档在上传之后又变了（下次打开会误报存档冲突）
  function markOnline() { if (ready() && !(Date.now() - (acc.lastActive || 0) < 5000)) { acc.lastActive = Date.now(); save(); } }
  setInterval(function () { if (ready() && onlineSeen) markOnline(); }, 120000);
  document.addEventListener('visibilitychange', function () {
    if (!ready()) return;
    if (document.visibilityState === 'hidden') markOnline();
    else { loginRewards(); renderMailBadge(); }   // 电脑睡眠后回来、跨过 0 点：补发离线经验和当天的登录奖励
  });
  window.addEventListener('pagehide', markOnline);
  function mailTodo() { return ready() ? mails().filter(function (m) { return !m.read || !m.got; }).length : 0; }
  function renderMailBadge() { var b = $('mail-badge'), n = mailTodo(); b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }
  /* 2026-10-18：17:36 那次更新清掉了小月亮、骨刃以前领悟的隐藏技能，后来决定保留。
   * 已经被清掉的，从服务器上那次部署前的存档备份里找回来（server/hlrestore.js），合并一次 */
  var hlFixBusy = false;
  function hlFix() {
    if (!ready() || acc.hlFix || hlFixBusy || !(window.CLOUD && CLOUD.user && CLOUD.user() && CLOUD.api)) return;
    hlFixBusy = true;
    CLOUD.api('GET', '/api/hlrestore').then(function (r) {
      hlFixBusy = false;
      if (!r || r._code !== 200 || !r.ready || !ready() || acc.hlFix) return;
      var got = [];
      ['moon', 'bone'].forEach(function (sid) {
        var L = (r.sp && Array.isArray(r.sp[sid]) ? r.sp[sid] : []).filter(function (n) { return typeof n === 'string' && SPMAP[sid] && (SPMAP[sid].hidden || []).indexOf(moveName(n)) >= 0; }).map(moveName);
        if (!L.length) return; var own = acc.mons.filter(function (m) { return m.sid === sid; }); if (!own.length) return;
        L.forEach(function (n) { var eq = own.filter(function (m) { return (m.moves || []).indexOf(n) >= 0; }); if (!eq.length) eq = [own.slice().sort(function (a, b) { return b.lv - a.lv; })[0]]; var add = 0; eq.forEach(function (m) { if (!Array.isArray(m.hl)) m.hl = []; if (m.hl.indexOf(n) < 0) { m.hl.push(n); add = 1; } }); if (add) got.push(SPMAP[sid].name + '「' + n + '」'); });
      });
      acc.hlFix = 1;
      if (got.length) sendMail({ id: 'hl-fix', title: '小月亮、骨刃的隐藏技能已恢复', body: '{name}，你好！\n小月亮、骨刃之前已经领悟过的隐藏技能，这次全部保留，不需要重新学习。已经帮你恢复：' + got.join('、') + '。\n以后还没领悟的，可以用「新月辉石」「灵骨粉末」解锁（竞技代币商店兑换）。给你添麻烦了！' });
      save(); renderTop();
    }, function () { hlFixBusy = false; });
  }
  // 投递邮件（全服邮件、登录奖励、离线经验、里程碑、名次、旧存档补发）：服务器结算（交易 mail，js/engine/award.js）；隔 30 秒以上才去一次，force 立刻去
  var mailSyncAt = 0, mailBusy = false;
  function deliverMail(force) {
    if (!ready()) return;
    hlFix();
    mails();
    // 2026-10-18：部分精灵的隐藏技能改成只能用道具解锁，发封说明邮件（没有附件）
    if (acc.hlReset > 0 && sendMail({ id: 'hl-reset', title: '隐藏技能的学习方式调整', body: '{name}，你好！\n部分精灵的隐藏技能，现在改成用道具解锁：芙罗拉星、坎伯兰星、庞贝星、莱汀陨石带、白之星的普通野生精灵用各自星球的特产，泰戈尔、荒芜、帕努托尔用BOSS专属道具，三只初始精灵用「地球元素」。\n解锁一次，你持有的同一种族的精灵就都能使用（LV40 以上才能装备）。\n你之前在战斗中领悟的这些精灵的隐藏技能需要重新学习。学院部的 Bttp 也有话要跟你说，记得去黄冈 · 学院部看看。' })) save();
    if (mailBusy || (!force && Date.now() - mailSyncAt < 30000)) { renderMailBadge(); return; }
    mailBusy = true; mailSyncAt = Date.now();
    txRun('mail', { a: 'sync' }, function (r) { mailBusy = false; renderMailBadge(); if (r.n && $('mailbox')) { var bx = $('mailbox').querySelector('.mailbox'); if (bx) bx.innerHTML = mailHTML(); } },
      function (err) { mailBusy = false; if (err === '') mailSyncAt = 0; renderMailBadge(); });
  }
  // 领附件：服务器结算（交易 mail get / all）。done(领到的东西的文字列表)
  function claimMail(m, done) {
    if (!m || m.got) return;
    txRun('mail', { a: 'get', id: m.id }, function (r) { renderTop(); done(attList(m.att)); });
  }
  function claimAll(done) {
    var got = []; mails().forEach(function (m) { if (!m.got) got = got.concat(attList(m.att)); });
    if (!got.length) return;
    txRun('mail', { a: 'all' }, function () { renderTop(); done(got); });
  }
  var mailOpen = null;
  function mailHTML() {
    var L = mails(), left = L.filter(function (m) { return !m.got; }).length;
    var items = L.map(function (m, i) {
      var on = mailOpen === m.id, A = attList(m.att);
      return '<li class="mb-item' + (m.read ? '' : ' unread') + (on ? ' open' : '') + '"><button type="button" class="mb-head" data-mbopen="' + i + '" aria-expanded="' + on + '">' +
        '<span class="mb-dot" aria-hidden="true"></span><span class="mb-t"><b>' + esc(m.title) + '</b><small>' + esc(m.from) + ' · ' + esc(m.date) + '</small></span>' +
        (A.length ? '<span class="chip mb-att' + (m.got ? ' got' : '') + '">' + (m.got ? '已领取' : '附件') + '</span>' : '') + '</button>' +
        (on ? '<div class="mb-body">' + esc(m.body.replace(/\{name\}/g, acc.name)).split('\n').map(function (p) { return '<p>' + p + '</p>'; }).join('') +
          (A.length ? '<div class="mb-atts"><b>附件</b>' + A.map(function (x) { return '<span class="chip">' + esc(x) + '</span>'; }).join('') + '</div>' +
            (m.got ? '<p class="hint">附件已领取</p>' : '<button type="button" class="btn primary" data-mbget="' + i + '">领取附件</button>') : '') + '</div>' : '') + '</li>';
    }).join('');
    return '<span class="tape l"></span><span class="tape r"></span><span class="step">荆楚号 · 船员邮箱</span><h2>邮箱</h2>' +
      '<div class="mb-tools"><span class="hint">共 ' + L.length + ' 封' + (left ? '，' + left + ' 封有附件没领' : '') + '</span>' +
      '<button type="button" class="btn ghost" data-mbclean="1"' + (L.some(function (m) { return m.read && m.got; }) ? '' : ' disabled') + '>删除已读已领</button>' +
      '<button type="button" class="btn primary" data-mball="1"' + (left ? '' : ' disabled') + '>一键领取</button></div>' +
      (L.length ? '<ul class="mb-list">' + items + '</ul>' : '<p class="hint mb-empty">邮箱是空的。</p>') +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-mbx="1">关闭</button></div>';
  }
  function openMailbox() {
    deliverMail(true);
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'mailbox';
    var box = document.createElement('div'); box.className = 'soc-box mailbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '邮箱');
    d.appendChild(box); document.body.appendChild(d);
    var L = mails();
    if (!mailOpen && L[0]) { mailOpen = L[0].id; if (!L[0].read) { L[0].read = true; save(); } }
    function draw() { var L0 = box.querySelector('.mb-list'), y = L0 ? L0.scrollTop : 0; box.innerHTML = mailHTML(); var L1 = box.querySelector('.mb-list'); if (L1) L1.scrollTop = y; renderMailBadge(); }
    draw();
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-mbx]')) { d.remove(); return; }
      var t;
      if ((t = e.target.closest('[data-mbopen]'))) { var m = mails()[+t.dataset.mbopen]; mailOpen = mailOpen === m.id ? null : m.id; if (!m.read) { m.read = true; save(); } draw(); return; }
      if ((t = e.target.closest('[data-mbget]'))) { claimMail(mails()[+t.dataset.mbget], function (got) { renderRes(); draw(); if (got.length) toast('领取了：' + got.join('、') + '。'); }); return; }
      if (e.target.closest('[data-mball]')) {
        claimAll(function (all) { renderRes(); draw(); if (all.length) toast('一键领取了 ' + all.length + ' 项附件：' + all.join('、') + '。'); }); return;
      }
      if (e.target.closest('[data-mbclean]')) { acc.mail = mails().filter(function (m) { return !(m.read && m.got); }); save(); draw(); return; }
    });
  }
  $('mail-btn').addEventListener('click', openMailbox);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('mailbox')) $('mailbox').remove(); });

  /* ---------- 每日任务：每天 0:00 刷新，一共 7 个：3 个竞技对战任务，开放了精灵大乱斗的话大概率有 1 个大乱斗任务，其余从探索类里抽 ----------
   * 2026-10-12 起奖励翻倍（rw 里已经是翻倍后的数），当天已经领过的按差额补发到邮箱 */
  var DAILY_N = QST.DAILY_N, DAILY = QST.DAILY;   // 任务表和抽取规则在 js/engine/quest.js（服务器和浏览器共用）
  var DAILY_X10_OLD = { ar_play3: 600, ar_rank2: 800, ar_win1: 1000, ar_sand1: 400, bw_1: 1000, bw_win1: 1200, wd_win5: 800, wd_catch1: 600, bs_1: 600, hm_1: 600, pve_2: 600 };   // 2026-10-18 晚：每日任务经验提高（×5）之前的经验（补差额用）
  var DAILY_OLD = { ar_play3: [300, 100], ar_rank2: [400, 120], ar_win1: [500, 150], ar_sand1: [200, 80], wd_win5: [400, 120], wd_catch1: [300, 150], bs_1: [300, 100], hm_1: [300, 100], pve_2: [300, 100] };   // 翻倍前的奖励（补差额用）
  function todayKey() { return PVE.bjDay(Date.now()); }   // 北京时间（2026-10-25 起和服务器一致）
  var dailyTold = {};
  function daily() {
    if (!ready()) return null;
    var before = acc.daily ? JSON.stringify(acc.daily) : '';
    var D = QST.daily(acc, Date.now());
    if (JSON.stringify(D) !== before) save();
    return D;
  }
  // 每日任务的进度：用服务器网址玩时由服务器加（对战结算、交易），这里只提示刚完成的；本地双击打开时在本机加
  function dailyHit(kind, n) {
    if (!ready()) return;
    if (!srvMode()) { if (kind === 'catch') QST.pathHit(acc, 'caught'); QST.hit(acc, kind, n, Date.now()); save(); }
    dailyNote(kind);
  }
  function dailyNote(kind) {
    var D = daily(); if (!D) return; var out = [];
    D.list.forEach(function (t) { var d = DAILY[t.id], k = D.date + ':' + t.id; if (d && (!kind || d.kind === kind) && t.p >= d.n && !t.c && !dailyTold[k]) { dailyTold[k] = 1; out.push(d.t); } });
    if (out.length && !REW.collect) setTimeout(function () { toast('每日任务完成：' + out.join('、') + '。到航行日志或任务面板领取奖励。'); }, 1200);
  }
  function dailyClaimable() { var D = daily(); return D ? D.list.filter(function (t) { return !t.c && t.p >= DAILY[t.id].n; }).length + (!D.allClaimed && QST.dailyAllReady(acc, Date.now()) ? 1 : 0) : 0; }
  function claimDaily(i, after) {
    var D = daily(), t = D && D.list[i]; if (!t || t.c || t.p < DAILY[t.id].n) return;
    txRun('daily', { i: i }, function (r) {   // 服务器结算（js/engine/quest.js）
      renderRes(); if (after) after();
      toast('领取了每日任务奖励：累积经验 +' + fmt(r.exp) + '，能量 +' + fmt(r.energy) + '。');
    });
  }
  var dailyAllBusy = false;
  function claimDailyAll() {
    var D = daily(); if (!D || D.allClaimed || dailyAllBusy || !QST.dailyAllReady(acc, Date.now())) return;
    dailyAllBusy = true;
    txRun('dailyAll', {}, function (r) {
      dailyAllBusy = false; renderRes(); renderQBadge();
      if ($('quest-dlg')) renderQuests(); if (page === 'log') renderLog();
      toast(r.already ? '今天的额外奖励已经领取' : '领取了全部完成奖励：累积经验 +10,000，圣晶石 +2');
    }, function (err) { dailyAllBusy = false; toast(err || '领取失败，请重试'); });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-daily-all]'); if (b && !b.disabled) claimDailyAll(); });
  window.HSEV = function (type, d) {
    if (!ready()) return;
    if (type === 'hidden') {   // 战斗中领悟了隐藏技能
      d.forEach(function (g) { var m = mon(g.u); if (!m) return; if (!m.hl) m.hl = []; if (m.hl.indexOf(g.mv) < 0) m.hl.push(g.mv); });
      save(); return;
    }
    if (type === 'bossfx') { if (!acc.seenFx) acc.seenFx = {}; if (!acc.seenFx[d.k]) { acc.seenFx[d.k] = Date.now(); save(); } return; }   // 隐藏的BOSS特效第一次发动（之后在BOSS页显示）
    if (type !== 'arena') return;
    dailyHit('arena');
    if (d.rank) { if (!d.srv && !d.quit && !srvMode()) QST.pathHit(acc, 'ranked'); dailyHit('rankPlay'); if (d.result === 'win') dailyHit('rankWin'); } else dailyHit('sandbox');
    if (d.srv) {   // 服务器结算的（2026-10-25）：奖励服务器已经发了，这里只写提示
      var rx = d.srv.rexp, messages = []; renderRes();
      if (rx && !rx.full) {
        d.rewards.push('累积经验 +' + fmt(rx.exp), '竞技代币 +' + rx.tok);
        messages.push('今日排位奖励 ' + rx.n + ' / ' + rx.max + ' 局');
      }
      if (rx && rx.full) messages.push('今天的 ' + rx.max + ' 局平衡排位经验与代币奖励已经领完了');
      if (d.srv.candy) d.rewards.push('拐杖糖 +' + d.srv.candy);
      return messages.join(' · ') || undefined;
    }
    // 平衡排位：每天前 10 局各给 1000 累积经验和 20 竞技代币（认输不算）
    if (d.rank && !d.quit) {
      var candy = CHRISTMAS.rankCandy(acc, RANK_SEASON.id, d.result, d.quit);
      var n = rankToday();
      if (n < RANK_EXP_N) {
        acc.rankExp = { d: bjDay(), n: n + 1 };
        earn('rankExp', bjDay() + ':' + (n + 1), { exp:RANK_EXP, tokens:RANK_TOKEN });
        d.rewards.push('累积经验 +' + fmt(RANK_EXP), '竞技代币 +' + RANK_TOKEN);
      }
      if (candy) d.rewards.push('拐杖糖 +' + candy);
      if (d.rewards.length) { save(); renderRes(); }
      return n < RANK_EXP_N ? '今日排位奖励 ' + (n + 1) + ' / ' + RANK_EXP_N + ' 局' : '今天的 ' + RANK_EXP_N + ' 局平衡排位经验与代币奖励已经领完了';
    }
  };
  // 2026-10-14 起每局 1000 经验（每天 10 局共 10000）并掉落 20 竞技代币；RANK_EXP_OLD 用来给当天已经打过的局补差额
  var RANK_EXP = 1000, RANK_EXP_N = 10, RANK_TOKEN = 20, RANK_EXP_OLD = 600;
  function rankToday() { return acc && acc.rankExp && acc.rankExp.d === bjDay() ? acc.rankExp.n || 0 : 0; }
  function dailyHTML(inQuest) {
    var D = daily(); if (!D) return '';
    var complete = D.list.filter(function (t) { return DAILY[t.id] && t.p >= DAILY[t.id].n; }).length, all = QST.dailyAllReady(acc, Date.now());
    return '<section class="daily-all' + (D.allClaimed ? ' claimed' : all ? ' ready' : '') + '"><div><b>每日任务全部完成奖励</b><p>累积经验 ×10,000　圣晶石 ×2</p><small>今日完成 ' + complete + ' / ' + D.list.length + ' 项</small></div><button type="button" class="btn' + (all && !D.allClaimed ? ' primary' : '') + '" data-daily-all' + (!all || D.allClaimed || dailyAllBusy ? ' disabled' : '') + '>' + (D.allClaimed ? '已领取' : all ? '领取额外奖励' : '全部完成后领取') + '</button></section><ul class="daily">' + D.list.map(function (t, i) {
      var d = DAILY[t.id], ok = t.p >= d.n, lock = d.arena && !arenaOpen();
      return '<li class="dl' + (t.c ? ' done' : ok ? ' ok' : '') + '">' + (d.brawl ? '<span class="chip dl-tag bw">大乱斗</span>' : d.arena ? '<span class="chip dl-tag">竞技</span>' : '<span class="chip dl-tag ex">探索</span>') +
        '<span class="dl-t"><b>' + esc(d.t) + '</b><small>奖励：累积经验 ×' + fmt(d.rw.exp) + '、能量 ×' + fmt(d.rw.energy) + (lock ? ' · 完成孝感大厅支线后才能进行竞技对战' : '') + '</small></span>' +
        '<span class="dl-p"><i style="width:' + Math.round(t.p / d.n * 100) + '%"></i><em>' + t.p + ' / ' + d.n + '</em></span>' +
        (t.c ? '<span class="dl-st">已领取</span>' : ok ? '<button type="button" class="btn primary" data-dclaim="' + i + '">领取</button>' : inQuest ? qArrow('qpathgo', questActivityRoute(d.kind), d.t) : '<span class="dl-st">进行中</span>') + '</li>';
    }).join('') + '</ul><p class="hint">每天 0:00 刷新。每天 7 个：必定有 3 个竞技对战任务，开放精灵大乱斗后经常会有 1 个大乱斗任务，其余从探索类任务里抽取。</p>';
  }

  /* ---------- 航行日志：近期重点、精灵与挑战、培养与基地、活动与任务 ---------- */
  // 更新记录保留原始日期；同一天的旧公告收在同一折叠组
  function changelogHTML() {
    var L = typeof CHANGELOG !== 'undefined' ? CHANGELOG : [];
    if (!L.length) return '';
    var one = function (c) { return '<div class="cl-entry"><p class="cl-h"><b>' + esc(c.title) + '</b><span>' + esc(c.date) + '</span></p><ul>' + c.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>'; };
    var days = [], groups = {};
    L.slice(1).forEach(function (c) { if (!groups[c.date]) { days.push(c.date); groups[c.date] = []; } groups[c.date].push(c); });
    return '<article class="log-card wide changelog"><span class="tape l"></span><span class="chip log-tag">近期改动</span><h3>更新公告</h3>' +
      '<p class="hint">同类调整合并整理，历史记录按日期查看。</p>' + L.slice(0, 1).map(one).join('') +
      days.map(function (d) { return '<details class="cl-more"><summary>' + esc(d) + ' · ' + groups[d].length + ' 条更新</summary>' + groups[d].map(one).join('') + '</details>'; }).join('') + '</article>';
  }
  // 「精灵改动」专栏（2026-10-19）：内容写在 js/data/monchanges.js。加强红色 ▲、削弱绿色 ▼、调整灰色 ◆
  function monChangesHTML() {
    var L = typeof MON_CHANGES !== 'undefined' ? MON_CHANGES : [];
    var mark = { up: ['▲', '加强'], down: ['▼', '削弱'], adj: ['◆', '调整'] };
    var one = function (c) {
      var s = SPMAP[c.sid], img = s ? (SPRITES[c.sid] || '') : '';
      return '<div class="mc-entry"><div class="mc-head">' + (img ? '<img src="' + img + '" alt="">' : '') + '<b>' + esc(c.boss || (s ? s.name : c.sid)) + '</b>' + (c.boss ? '<span class="chip mc-boss">BOSS</span>' : '') + '<span class="mc-date">' + esc(c.date) + '</span></div><ul>' +
        c.items.map(function (x) { var m = mark[x[0]] || mark.adj; return '<li class="mc-' + (mark[x[0]] ? x[0] : 'adj') + '"><span class="mc-tag">' + m[0] + ' ' + m[1] + '</span>' + esc(x[1]) + '</li>'; }).join('') + '</ul></div>';
    };
    return '<article class="log-card mon-changes"><span class="tape r"></span><span class="chip log-tag">平衡调整</span><h3>精灵改动</h3>' +
      '<p class="hint"><span class="mc-key up">▲ 加强</span><span class="mc-key down">▼ 削弱</span><span class="mc-key adj">◆ 调整</span>　最新的在最上面。</p>' +
      (L.length ? L.slice(0, 4).map(one).join('') + (L.length > 4 ? '<details class="cl-more"><summary>更早的改动（' + (L.length - 4) + ' 条）</summary>' + L.slice(4).map(one).join('') + '</details>' : '') : '<p class="hint">暂时没有精灵改动。</p>') + '</article>';
  }
  /* 每天第一次打开游戏：弹出半屏的「更新公告」，列出上次看过之后新增的改动（没有新的就显示最新一条）。
   * 看过哪些记在存档里（newsSeen），所以换设备也不会重复算「新」；当天弹过就不再弹（newsDay）。
   * 正在对战或看剧情时先不弹，等结束后再弹。 */
  function clKey(c) { return c.date + '|' + c.title; }
  function newsCheck() {
    if (ex.baseEdit || !ready() || typeof CHANGELOG === 'undefined' || !CHANGELOG.length || acc.newsDay === dayStr()) return;
    if (!$('battle').hidden || ex.fighting || (ex.mode && (ex.mode === 'intro' || ex.view === 'vn')) || $('news') || $('mailbox') || $('story-news') || document.querySelector('.soc-dlg')) return;
    var first = !Array.isArray(acc.newsSeen), seen = first ? [] : acc.newsSeen;   // 第一次弹：只列最近 3 条，不然一下子十几条太多
    var fresh = first ? CHANGELOG.slice(0, 3) : CHANGELOG.filter(function (c) { return seen.indexOf(clKey(c)) < 0; });
    var list = fresh.length ? fresh.slice(0, 5) : CHANGELOG.slice(0, 1);
    acc.newsDay = dayStr(); acc.newsSeen = CHANGELOG.slice(0, 60).map(clKey); save();
    var d = document.createElement('div'); d.className = 'soc-dlg news-dlg'; d.id = 'news';
    d.innerHTML = '<div class="soc-box news-box" role="dialog" aria-modal="true" aria-labelledby="news-h"><span class="tape l"></span><span class="tape r"></span>' +
      '<div class="news-top"><span class="step">航行日志 · ' + dayStr() + '</span><h2 id="news-h">' + (first ? '最近的更新公告' : fresh.length ? '有 ' + fresh.length + ' 条新的更新公告' : '今天的航行日志') + '</h2></div>' +
      '<div class="news-list">' + list.map(function (c) {
        var isNew = fresh.indexOf(c) >= 0;
        return '<div class="cl-entry"><p class="cl-h"><b>' + esc(c.title) + '</b>' + (isNew ? '<span class="news-new">新</span>' : '') + '<span>' + esc(c.date) + '</span></p><ul>' + c.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
      }).join('') + (first || fresh.length > list.length ? '<p class="hint">更早的改动都在航行日志的「更新公告」里。</p>' : '') + '</div>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-nlog="1">去航行日志</button><button type="button" class="btn primary" data-nx="1">知道了</button></div></div>';
    document.body.appendChild(d);
    var close = function () { d.remove(); };
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-nx]')) { close(); return; }
      if (e.target.closest('[data-nlog]')) { close(); if ($('battle').hidden) go('log'); }
    });
    document.addEventListener('keydown', function esc0(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', esc0); } });
    d.querySelector('[data-nx]').focus();
  }
  setInterval(function () { if (document.visibilityState === 'visible') { storyNewsCheck(); newsCheck(); } }, 20000);
  /* 新剧情上线通知（2026-10-31）：每推出一批新剧情，在 STORY_NEWS 最前面加一条；每个存档只弹一次（记在 storyNews） */
  var STORY_NEWS = [
    { id: 'pp-1', title: '第三章 · 庞贝星（上）', sub: '第二十段 ～ 第二十二段', card: 'pompeii', site: 'pp1', d: '辰爷骑着邪恶水臂跑了。跟着Bttp留下的信号，去那颗全是岩浆的星球找人。记得带一只水系或冰系精灵。' },
    { id: 'kb-4', title: '第二章 · 完结', sub: '第十九段 · 玫瑰之战', card: 'nebula', site: 'kb8', d: '想让坎伯兰星活下去，就只能打败那团星云。这一次，Cumber 和她的老朋友们也会站在你身边。' },
    { id: 'kb-3', title: '坎伯兰星保卫战', sub: '第十八段 · 星云显现', card: 'nebula', site: 'kb7', d: '一鸟唤醒了海里所有休眠的奥多亚克。和全服船员一起守住深海基站吧——然后，迎接从深海升起的东西。' },
    { id: 'kb-2', title: '第二章 · 坎伯兰星（续）', sub: '第十五段 ～ 第十七段', card: 'kb', site: 'kb4', d: '顺着墨迹追上辰爷，被巨浪拍进深海，在海底遇见一位十九世纪的调查队员。' },
    { id: 'kb-1', title: '第二章 · 坎伯兰星', sub: '第十二段 ～ 第十四段', card: 'kb', site: 'kb1', d: '远航禁闭海洋。荆楚号的下一站，是一颗被海洋覆盖的星球。' }
  ];
  function storyNewsCheck() {
    if (ex.baseEdit || !ready() || !acc.introDone || !STORY_NEWS.length) return;
    if (!$('battle').hidden || ex.fighting || (ex.mode && (ex.mode === 'intro' || ex.view === 'vn')) || $('news') || $('mailbox') || $('story-news') || document.querySelector('.soc-dlg')) return;
    var seen = Array.isArray(acc.storyNews) ? acc.storyNews : [], N = STORY_NEWS.filter(function (x) { return seen.indexOf(x.id) < 0; })[0];
    if (!N) return;
    acc.storyNews = STORY_NEWS.map(function (x) { return x.id; }).concat(seen.filter(function (k) { return !STORY_NEWS.some(function (x) { return x.id === k; }); })).slice(0, 50); save();
    var tgt = MAIN_Q.filter(function (id) { return unlocked(id) && !prog(id).done; })[0];   // 从最早一段还没读的主线开始（没读过上一批的也能接上）
    if (!tgt || MAIN_Q.indexOf(tgt) < MAIN_Q.indexOf(chapterOf(N.site) ? chapterOf(N.site).sites[0] : N.site)) tgt = null;
    var site = tgt || N.site, S = SITES[site], open = unlocked(site), C = N.card && CARDS[N.card];
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'story-news';
    d.innerHTML = '<div class="soc-box sn-box" role="dialog" aria-modal="true" aria-label="新剧情上线"><span class="tape l"></span><span class="tape r"></span>' +
      (C ? '<div class="sn-art"><img class="sn-bg" src="' + BG[C.bg] + '" alt=""><img class="sn-card" src="' + C.img + '" alt=""></div>' : '') +
      '<span class="step">新剧情上线</span><h2>' + esc(N.title) + '</h2><p class="sn-sub">' + esc(N.sub) + '</p><p>' + esc(N.d) + '</p>' +
      '<p class="hint">' + (prog(site).done ? '你已经读过了。' : open ? '从「' + esc(S.chapter) + '」开始：' + (S.dept ? '荆楚号 · ' + S.dept + ' · ' + S.name : PLANETS.filter(function (p) { return p.id === S.planet; })[0].name + ' · 剧情') + '。' : '开放条件：' + (prog(S.after).done && S.needText ? esc(S.needText) : '读完「' + esc(SITES[S.after].chapter) + '」') + '。') + '</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-snx="1">知道了</button>' + (open ? '<button type="button" class="btn primary" data-sngo="' + site + '">前往</button>' : '<button type="button" class="btn primary" data-snq="1">查看主线任务</button>') + '</div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-snx]')) { d.remove(); return; }
      var g = e.target.closest('[data-sngo]'); if (g) { d.remove(); questGo(g.dataset.sngo); return; }
      if (e.target.closest('[data-snq]')) { d.remove(); openQuests('main'); }
    });
  }
  var QQ_GROUP = '1124145809';   // 航行日志最上方显示的船员 QQ 群
  $('pg-log').addEventListener('click', function (e) {
    var gb = e.target.closest('[data-gift]'); if (gb && !gb.disabled && ready()) { gb.disabled = true; txRun('compGift', { id: gb.dataset.gift }, function () { toast(gb.dataset.gift === 'sum1' ? '领取了召唤上线纪念：圣晶石 ×30！去荆楚号的「召唤」试试手气吧。' : gb.dataset.gift === 'base1' ? '领取了基地改版纪念礼包！三个纪念摆件已经放进基地的摆件库。' : '领取了补偿大礼包！经验已放进经验背包，道具已放入储存箱。'); renderRes(); renderLog(); }, function () { gb.disabled = false; }); return; }
    if (!e.target.closest('[data-copyqq]')) return;
    var done = function () { toast('群号 ' + QQ_GROUP + ' 已复制，打开 QQ 搜索加群即可。'); };
    // 网站是 http 打开的，浏览器不给用新的剪贴板接口，先用老办法复制
    var ta = document.createElement('textarea'); ta.value = QQ_GROUP; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, 99);
    var ok = false; try { ok = document.execCommand('copy'); } catch (er) {}
    ta.remove();
    if (ok) { done(); return; }
    try { navigator.clipboard.writeText(QQ_GROUP).then(done, function () { toast('QQ 群号：' + QQ_GROUP + '（没能自动复制，请长按群号手动复制）'); }); } catch (er) { toast('QQ 群号：' + QQ_GROUP + '（没能自动复制，请长按群号手动复制）'); }
  });
  // 精灵推荐：每期推荐一只精灵和它的一个技能，换一期只改 PICK
  var PICK = { no: 1, sid: 'tagore', lv: 25, move: '慈悲气波', title: '胖虎 · 抓精灵的好帮手',
    body: ['想抓的精灵总是一不小心就被打倒？试试胖虎的<b>「慈悲气波」</b>：就算这一下足以击败对方，也会给它留下 <b>1 点体力</b>。',
      '对方体力越低越好抓。先用慈悲气波把野生精灵打到只剩 1 点体力，再扔捕捉装置，稀有精灵和异色精灵都不怕失手。'],
    how: '击败古城防卫部简单难度的泰戈尔，可以领养一只小胖虎。它在 LV15 学会慈悲气波，LV25 进化成胖虎。' };
  // 航行日志 · 旅行精灵叶子喵（规则见 TRAVEL；只说在不在，不说在哪，让船员们互相通知）
  function travelLogHTML() {
    var now = Date.now(), t = travelAt(now), f = form({ sid: TRAVEL.sid, lv: TRAVEL.lv }), hm = function (ms) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
    var nx = t.start > now ? t : travelAt((t.h + 1) * 3600000);
    var st = !travelOpen() ? '先去完成芙罗拉星的世界任务「旅行猫」，叶子喵才会开始在各个星球旅行。' : t.active ? (travelDone(t.h) ? '这一次的叶子喵你已经挑战过了，下一次大约在 ' + hm(travelAt((t.h + 1) * 3600000).start) + ' 出现。' : '叶子喵正在某个星球旅行！还会停留 ' + Math.max(1, Math.ceil((t.end - now) / 60000)) + ' 分钟——它在哪儿？问问其他船员吧。')
      : '叶子喵正在赶路，下一次大约在 ' + hm(nx.start) + ' 出现，停留 ' + TRAVEL.dur + ' 分钟。';
    return '<article class="log-card travel"><span class="tape r"></span><span class="chip log-tag">旅行精灵</span><h3>旅行精灵叶子喵</h3>' +
      '<div class="pick-row"><div class="pick-art travel-art"><img src="' + f.img + '" alt="' + esc(f.name) + '"></div><div class="pick-txt">' +
      '<p>叶子喵背着魔杖到处旅行，每个小时都会在某个星球的某个场景里停留<b>连续 20 分钟</b>。所有船员看到的都是同一只，发现了记得告诉大家！</p>' +
      '<p>它是 <b>LV30</b> 的强敌，不能捕捉；每次出现，每名船员只能挑战 <b>1 次</b>。击败它可以获得<b>累积经验 ×3,000</b>，还有 <b>50%</b> 的概率掉落「叶子喵的叶片」。</p>' +
      '<p><b>5 片叶片</b>在黄石 · 冶炼坊合成「叶子喵的精元」，放进神农架 · <b>精灵保育仓</b>孵化 <b>8 小时</b>，就能得到属于你的叶子喵！</p>' +
      '</div></div><p class="log-st' + (travelOpen() && t.active && !travelDone(t.h) ? ' on' : '') + '">' + st + '</p>' + (!travelOpen() ? (prog('flora2').done ? '<button type="button" class="btn primary" data-golog="travelcat">去做世界任务「旅行猫」</button>' : '<p class="hint">读完芙罗拉星主线「卡罗的不安」后，世界任务「旅行猫」就会开放。</p>') : '') + '</article>';
  }
  // 航行日志 · 稀有野怪：爱吃米饭的米饭火鸡（规则见 RICE）
  // 航行日志 · 新精灵莱克（2026-11-02）：莱汀陨石带的稀有精灵
  function leibnizLogHTML() {
    var s = SPMAP.leibniz, sh = SHINY_SPRITES.leibniz_s1;
    return '<article class="log-card rice lb-log"><span class="tape l"></span><span class="chip log-tag">获取精灵</span><h3>陨石带的飞翼 · 莱克</h3>' +
      '<div class="pick-row"><div class="pick-art lb-art"><img src="' + formImg(s, 0) + '" alt="莱克">' + (sh ? '<img class="lb-sh" src="' + sh + '" alt="异色莱克">' : '') + '</div><div class="pick-txt">' +
      '<p>新精灵<b>莱克</b>（电 · 飞行）登场！它在陨石带中不断穿梭飞行，稍不留神就会撞到锰怪身上。</p>' +
      '<p>莱克 → LV25 莱克蝠 → LV50 <b>莱布尼茨</b>。特性「疾驰」：攻击命中时，附加双方速度差 10% 的固定伤害。</p>' +
      '<ol class="rice-steps"><li>在<b>莱汀陨石带</b>的野外，有很小的概率遇到莱克（稀有精灵）。</li><li>其中 <b>3%</b> 是蓝色的<b>异色</b>莱克！</li><li>隐藏技能和等级上限用<b>闪电球体</b>解锁。</li></ol>' +
      '</div></div></article>';
  }
  function riceLogHTML() {
    var f = form({ sid: RICE.sid, lv: RICE.lv }), b = acc && acc.riceBowl;
    var st = b ? '你已经在熔岩原放了一碗饭，去那里等等看吧。' : acc && acc.items.c_bowl > 0 ? '你手里有 ' + acc.items.c_bowl + ' 碗饭，带去庞贝星的熔岩原吧。' : '';
    return '<article class="log-card rice"><span class="tape l"></span><span class="chip log-tag">稀有野怪</span><h3>爱吃米饭的米饭火鸡</h3>' +
      '<div class="pick-row"><div class="pick-art rice-art"><img src="' + f.img + '" alt="' + esc(f.name) + '"></div><div class="pick-txt">' +
      '<p>它总是背着一筐米饭，平时很难见到。不过只要闻到米饭的香味，它就会自己找上门来！</p>' +
      '<ol class="rice-steps"><li>在<b>芙罗拉星</b>击败野生精灵，每只有 <b>10%</b> 的概率掉落<b>水稻种子</b>。</li>' +
      '<li>在恩施 · <b>太空种植园</b>种下，<b>12 小时</b>后收获一大把米饭。</li>' +
      '<li>到黄石 · <b>冶炼坊</b>，用 <b>500 粒米饭</b>盛成<b>一碗饭</b>。</li>' +
      '<li>把这碗饭放在<b>庞贝星 · 熔岩原</b>的一个场景里。之后这个场景里有 <b>2%</b> 的概率出现米饭火鸡。</li></ol>' +
      '</div></div><p class="hint">捕捉或击败米饭火鸡之后，那碗饭就被吃光了，想再见到它要重新盛一碗。太空种植园在读完恩施的支线「伟大的种植园」后开放。' + (st ? '<b> ' + st + '</b>' : '') + '</p></article>';
  }
  function pickHTML() {
    var f = form({ sid: PICK.sid, lv: PICK.lv }), M0 = M[PICK.move];
    return '<article class="log-card pick"><span class="tape r"></span><span class="chip log-tag">精灵推荐 · 第 ' + PICK.no + ' 期</span><h3>' + esc(PICK.title) + '</h3>' +
      '<div class="pick-row"><div class="pick-art"><img src="' + f.img + '" alt="' + esc(f.name) + '"></div><div class="pick-txt">' + PICK.body.map(function (t) { return '<p>' + t + '</p>'; }).join('') +
      (M0 ? '<p class="pick-mv"><b>' + esc(PICK.move) + '</b> · ' + esc(M0.type) + '系 · ' + esc(M0.cat) + ' · 威力 ' + M0.power + '</p>' : '') + '</div></div>' +
      '<p class="hint">' + PICK.how + '</p></article>';
  }
  /* 航行日志 · 立绘更新投票（服务器 server/artvote.js 计票；每人最多 5 只，截止前可以改）
   * ART_VOTE：还没有完全换上新立绘的精灵（某一阶还是旧图或占位图）。新立绘换上后从这里删掉即可 */
  var ART_VOTE = ['dragon', 'squid', 'wind', 'pluto', 'pede', 'tagore', 'faraday', 'frost', 'wild', 'barren', 'mush', 'kaleo', 'siren', 'bone', 'phantom', 'shroom', 'turkey', 'firemouse'];
  // 已经换上新立绘的形态（其余形态待更新）
  var ART_NEW = { hephaestus: [0, 1, 2], barren: [1], wind: [0], tagore: [1, 2], faraday: [0], mush: [0], kaleo: [0], shroom: [0], turkey: [0, 1, 2], squid: [0, 1, 2] };
  var AV_END = Date.UTC(2026, 9, 16, 16, 0, 0);   // 北京时间 10 月 16 日 24:00 截止（服务器也按这个时间）
  var AV = { data: null, picks: null, busy: false, err: '', t: 0 };
  function avOnline() { return !!(window.CLOUD && CLOUD.user && CLOUD.user()); }
  function avLoad() {
    if (!avOnline() || AV.busy) return;
    AV.busy = true;
    CLOUD.api('GET', '/api/artvote').then(function (r) {
      AV.busy = false;
      if (r._code !== 200) { AV.err = r.error || '读取失败'; avDraw(); return; }
      AV.data = r; AV.t = Date.now(); AV.err = ''; if (!AV.picks) AV.picks = r.mine.slice(); avDraw();
    }).catch(function () { AV.busy = false; AV.err = '连不上服务器'; avDraw(); });
  }
  function avDraw() { var el = $('artvote'); if (el) el.innerHTML = artVoteInner(); }
  function artVoteInner() {
    var closed = Date.now() >= AV_END || !!(AV.data && AV.data.closed);
    if (!avOnline()) return '<p class="hint">投票需要联网：用服务器网址打开游戏并登录后才能投票。</p>';
    if (AV.err) return '<p class="hint red">' + esc(AV.err) + '</p>';
    if (!AV.data) return '<p class="hint">正在读取投票……</p>';
    var T = AV.data.tally || {}, picks = AV.picks || [], mine = AV.data.mine || [], max = Math.max(1, Math.max.apply(null, ART_VOTE.map(function (k) { return T[k] || 0; })));
    var L = ART_VOTE.filter(function (k) { return SPMAP[k]; });
    var kn = function (k) { return owned(k) || !!(acc.forms && acc.forms[k] && acc.forms[k].some(Boolean)) || !!(acc.seen && acc.seen[k] !== undefined); };
    // 截止后按票数排；投票中把见过的精灵排在前面（没见过的和图鉴一样只显示剪影）
    L = L.slice().sort(closed ? function (a, b) { return (T[b] || 0) - (T[a] || 0); } : function (a, b) { return kn(b) - kn(a); });
    var changed = picks.length !== mine.length || picks.some(function (k) { return mine.indexOf(k) < 0; });
    var tiles = L.map(function (k) {
      var s = SPMAP[k], known = kn(k);
      var i = known ? (function () { var j = evoLast(s); while (j > 0 && !formKnown(k, j)) j--; return j; })() : 0;
      var nm = known ? topName(s) : '？？？', img = known ? '<img src="' + formImg(s, i) + '" alt="">' : silTag(k, 0);
      var done = ART_NEW[k] || [], todo = s.evo.map(function (e, j) { return j; }).filter(function (j) { return done.indexOf(j) < 0; });
      var on = picks.indexOf(k) >= 0, n = T[k] || 0;
      return '<button type="button" class="av-it' + (on ? ' on' : '') + '" data-avpick="' + k + '"' + (closed ? ' disabled' : '') + ' aria-pressed="' + on + '">' +
        '<span class="av-img">' + img + '</span><b>' + esc(nm) + '</b><small>待更新：' + (todo.length === s.evo.length ? '全部形态' : todo.map(function (j) { return stageLabel(s, j); }).join('、')) + '</small>' +
        '<span class="av-bar"><i style="width:' + (n / max * 100) + '%"></i></span><small class="av-n">' + n + ' 票</small>' + (on ? '<span class="av-ck">✓</span>' : '') + '</button>';
    }).join('');
    return '<p class="av-top"><span>已选 <b class="' + (picks.length ? 'red' : '') + '">' + picks.length + '</b> / ' + AV.data.max + '</span><span class="hint">已有 ' + AV.data.voters + ' 名船员投票' + (mine.length ? ' · 你已投票' : '') + '</span>' +
      (closed ? '<b class="red">投票已截止</b>' : '<button type="button" class="btn primary" data-avsend="1"' + (changed ? '' : ' disabled') + '>' + (mine.length ? '修改投票' : '提交投票') + '</button>') + '</p>' +
      '<div class="av-grid">' + tiles + '</div>';
  }
  function artVoteHTML() {
    if (avOnline() && (!AV.data || Date.now() - AV.t > 60000)) setTimeout(avLoad, 0);   // 打开航行日志时，超过 1 分钟就刷新票数
    var closed = Date.now() >= AV_END;
    return '<article class="log-card wide artvote"><span class="tape l"></span><span class="chip log-tag">立绘更新投票</span><h3>下一批想先换新立绘的精灵</h3>' +
      '<p>这些精灵还有形态没换上新立绘。选出你最想先看到新样子的精灵，<b>每人最多选 5 只</b>，截止前可以随时修改。票数最高的会优先安排！</p>' +
      '<p class="log-st' + (closed ? '' : ' on') + '">' + (closed ? '投票已于 10 月 16 日截止，感谢参与！' : '10 月 16 日 24:00 截止') + '</p>' +
      '<div id="artvote">' + artVoteInner() + '</div></article>';
  }
  // 航行日志 · BOSS「奥多亚克」困难难度（2026-10-27：原来是荒芜的卡片）
  function odoLogHTML() {
    var hard = levelOpen('odo', 2), won = bossWon('odo', 2), L = BOSSES.odo.lv[2];
    var st = won ? '你已经击败了困难难度的奥多亚克。' : hard ? '困难难度已经开放，可以挑战了！' : '击败普通难度的奥多亚克后开放。';
    return '<article class="log-card next wide barren-log"><span class="tape r"></span><span class="chip log-tag">BOSS挑战</span><h3>水系BOSS「奥多亚克」· 困难难度</h3>' +
      '<div class="next-art"><img src="' + SPRITES.odo + '" alt=""></div>' +
      '<p>坎伯兰星深海古代神殿附近的奥多亚克，会在歼灭形态和护阵形态之间切换，最后还会进入「虹霓暴走」。LV' + L.lv + '，' + L.hpText + '，首次击败获得' + rwList(L.reward).join('、') + '。</p>' +
      '<p class="log-st' + (hard ? ' on' : '') + '">' + st + '</p>' +
      (bossOpen('odo') ? '<button type="button" class="btn" data-golog="boss-odo">去看看</button>' : '') + '</article>';
  }
  // 补偿大礼包（2026-10-28）：航行日志最上面，每人领一次，领完卡片消失（服务器结算：js/engine/tx.js 的 compGift）
  function giftLogHTML(only) {
    return (only ? [only] : ['base1', 'comp1']).map(function (id) {
      var G = TX.D.GIFTS[id]; if (!G || (acc.gifts && acc.gifts[id])) return '';
      var list = rwList({ exp: G.exp, energy: G.energy, items: G.items }).concat(Object.keys(G.deco || {}).map(function (k) { return '摆件「' + TX.D.BASE_DECO[k].n + '」×' + G.deco[k]; }));
      var intro = id === 'base1' ? '茶室升级成了「基地」！为了庆祝基地改版，送每位船员一套纪念摆件——三只初始精灵的小形态，镀了一层淡淡的金属光泽。领取后在基地点「编辑基地」就能摆出来；基地商城里也可以用 3,000 能量继续购买。' : '感谢各位船员的耐心！这份补偿每个账号都能领一次：';
      var art = id === 'base1' ? '<div class="gift-art">' + Object.keys(G.deco).map(function (k) { return '<img src="' + DECO_IMG[k] + '" alt="">'; }).join('') + '</div>' : '';
      return '<article class="log-card wide gift-card"><span class="tape l"></span><span class="tape r"></span><span class="chip log-tag">限时领取</span><h3>🎁 ' + G.name + '</h3>' + art +
        '<p>' + intro + '</p><ul class="gift-list">' + list.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
        '<div class="soc-foot"><button type="button" class="btn primary" data-gift="' + id + '">立即领取</button></div></article>';
    }).join('');
  }
  /* 航行日志（2026-11-01 改版）：左边一竖条标题（类型-名称），点标题在右边显示内容。每日任务不放在这里；更新公告在最下面 */
  function summonLogHTML() {
    var B = SUMMON.banner(Date.now()), nm = SPMAP[B.up].evo[0].n;
    return '<article class="log-card wide sum-log"><span class="tape l"></span><span class="chip log-tag">新玩法</span><h3>圣晶石召唤</h3>' +
      '<div class="next-art"><img src="' + SPRITES[B.up] + '" alt=""></div>' +
      '<p>荆楚号上开放了「召唤」！用圣晶石召唤，可以抽到当期 UP 精灵<b>' + esc(nm) + '</b>的精元（5%，第 50 次必出）、稀有精灵的精元、限定刻印、刻印激活晶片、性格重组合剂等丰厚奖励。每次召唤送召唤代币，可以在代币商店兑换。</p>' +
      '<p><b>12月6日零点（北京时间）召唤轮换：</b>邪恶水臂 → 幽冥水臂成为当期UP精灵，叶粒魔种暂时绝版。邪化之触用于新精灵隐藏技能；幻境叶果、幽冥水臂一系的等级上限突破使用地球元素；魔化之叶仍可兑换，已有精元与保底进度保留。</p>' +
      '<p>还有<b>友情点召唤</b>：每天免费十连一次。给好友送经验、借好友的助战精灵都能得到友情点。</p>' +
      '<p>全新的<b>刻印</b>系统：每只精灵可以装 3 个刻印，只在 PVE 对战中生效。</p>' +
      (acc.gifts && acc.gifts.sum1 ? '<p class="log-st">已领取召唤上线纪念：圣晶石 ×30</p>' : '<div class="sum-gift">' + H.itemIcon('g_core') + '<span><b>召唤上线纪念</b>：圣晶石 ×30（每位船员一次）</span><button type="button" class="btn primary" data-gift="sum1">领取</button></div>') +
      '<button type="button" class="btn' + (acc.gifts && acc.gifts.sum1 ? ' primary' : '') + '" data-golog="summon">去召唤</button></article>';
  }
  // 基地全面翻新（2026-11-03）：房型宣传图 + 纪念礼包 + 传送到自己的基地
  function baseLogHTML() {
    var R = TX.D.BASE_ROOMS, ks = Object.keys(R), cur = ks.indexOf(ui.logRoom) >= 0 ? ui.logRoom : ks[0], G = TX.D.GIFTS.base1, got = acc.gifts && acc.gifts.base1, op = homeOpen();
    var gift = !G ? '' : got ? '<p class="log-st">已领取基地改版纪念礼包</p>' : '<div class="sum-gift base-gift"><span class="bg-deco">' + Object.keys(G.deco).map(function (k) { return '<img src="' + DECO_IMG[k] + '" alt="">'; }).join('') + '</span><span><b>' + esc(G.name) + '</b>：' + Object.keys(G.deco).map(function (k) { return '摆件「' + esc(TX.D.BASE_DECO[k].n) + '」'; }).join('、') + '（每位船员一次）</span><button type="button" class="btn primary" data-gift="base1">领取</button></div>';
    return '<article class="log-card wide base-log"><span class="tape l"></span><span class="tape r"></span><span class="chip log-tag">版本更新</span><h3>基地全面翻新！</h3>' +
      '<div class="bl-main"><img src="' + BASE_UI[cur].img + '" alt="' + esc(R[cur].n) + '"><span class="bl-cap">' + esc(R[cur].n) + ' · ' + esc(baseRoomSource(cur)) + '</span></div>' +
      '<div class="bl-thumbs">' + ks.map(function (k) { return '<button type="button" class="bl-th' + (k === cur ? ' on' : '') + '" data-logroom="' + k + '"><img src="' + BASE_UI[k].img + '" alt=""><span>' + esc(R[k].n) + '</span></button>'; }).join('') + '</div>' +
      '<p>原来的茶室升级成了<b>基地</b>！目前收录 ' + ks.length + ' 种房型，拥有后可在编辑基地中随时切换。藤蔓树屋、星河观景舱各需 30,000 能量；圣诞冰屋在圣诞活动的Threego杂货铺用 5 个圣诞铃铛兑换；极寒冰宫、生态树舱暂不可获得。</p>' +
      '<p>点「编辑基地」可以自由摆放<b>摆件</b>：地板摆件放在地上，墙饰挂在墙上，按住拖动、左右转向，最多摆 40 个。留言板能收到好友的留言，展示的精灵也会在基地里走来走去。要孵化精元，可以去神农架的精灵保育区。</p>' +
      '<p><b>精灵展示已更新</b>：点击「添加精灵」或「切换精灵」，在列表内滑动查看等级和监督技能。切换时结算原精灵的展示经验，其他槽位保持原位。</p>' +
      '<p>好友可以来拜访你的基地，在「社交」里点「基地」就能去看看大家布置得怎么样。</p>' + gift +
      (op ? '<button type="button" class="btn primary" data-golog="myhome">前往我的基地</button>' : '<p class="hint">读完荆楚号 · 天门支线「陆羽茶室」后开放基地。</p>') + '</article>';
  }
  function logTopics() {
    return (typeof LOG_TOPICS !== 'undefined' ? LOG_TOPICS : []).map(function (c, i) { return { c: c, i: i }; }).sort(function (a, b) {
      var x = a.c.showcase, y = b.c.showcase;
      if (!!x !== !!y) return x ? -1 : 1;
      if (x && y) return String(y.released).localeCompare(String(x.released)) || (y.sequence || 0) - (x.sequence || 0) || a.i - b.i;
      return a.i - b.i;
    }).map(function (x) { return x.c; });
  }
  function promoLogHTML(c) {
    var p = c.showcase, s = SPMAP[c.sid], last = s.evo[s.evo.length - 1], open = p.route === 'boss-clementi' ? bossOpen('clementi') : wikiRouteOpen(p.route);
    var skills = (p.skills || s.def || s.moves).map(function (name) { var m = M[name]; if (!m) return ''; return '<li><div><b>' + esc(name) + '</b><small>' + esc(m.type) + ' · ' + esc(m.cat) + (m.hidden ? ' · 隐藏' : '') + '</small></div><p>' + esc(m.d || '') + '</p></li>'; }).join('');
    return '<article class="log-card wide log-promo" data-promo="' + esc(c.sid) + '" style="--promo-accent:' + esc(p.accent) + ';--promo-wash:' + esc(p.wash) + '">' +
      '<header class="log-promo-header"><span>新精灵档案</span><span>' + tchips(s.types) + '<b>No.' + esc(last.no || '') + '</b></span></header>' +
      '<div class="log-promo-stage"><button type="button" class="log-standee" data-promo-art="' + esc(c.sid) + '" aria-expanded="false" aria-controls="promo-skills-' + esc(c.sid) + '" aria-label="查看' + esc(s.name) + '的核心技能"><span class="log-standee-halo" aria-hidden="true"></span><img src="' + (p.art || SPRITES[c.sid]) + '" alt="' + esc(p.name || s.name) + '立绘"><span class="log-standee-hint">悬停或点击立绘 · 核心技能</span></button>' +
      '<div class="log-promo-heading"><small>' + esc(p.epithet) + '</small><h3>' + esc(p.name || s.name) + '</h3><p>' + esc(c.title) + '</p><span class="log-promo-role">' + esc(p.role) + '</span></div>' +
      '<div class="log-promo-story"><p class="log-promo-intro">' + esc(p.intro) + '</p><div class="log-promo-ability"><small>特性 / ' + esc(s.ability.n) + '</small><p>' + esc(s.ability.d) + '</p></div><p class="log-promo-play">' + esc(p.play) + '</p></div>' +
      '<section class="log-promo-skills" id="promo-skills-' + esc(c.sid) + '"><h4>核心技能</h4><ul>' + skills + '</ul></section></div>' +
      '<footer class="log-promo-source"><div><small>获得方式 · ' + esc(p.place) + '</small><p>' + esc(p.source) + '</p>' + (!open ? '<p class="log-promo-lock">' + esc(p.requirement) + '</p>' : '') + '</div><button type="button" class="log-promo-go" ' + (p.route === 'boss-clementi' ? 'data-golog="boss-clementi"' : 'data-logroute="' + esc(p.route) + '"') + ' aria-label="' + esc(p.action) + '" title="' + esc(open ? p.action : p.requirement) + '"' + (open ? '' : ' disabled') + '><span>' + esc(open ? p.action : '待解锁') + '</span><b aria-hidden="true">↗</b></button></footer>' +
      '<details class="log-promo-notes"><summary>查看精灵与挑战详情</summary><ul>' + c.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details></article>';
  }
  function wireLogPromos(host) {
    host.querySelectorAll('[data-promo-art]').forEach(function (b) {
      var stage = b.closest('.log-promo-stage'), pinned = false, hover = false;
      function reveal(on) { stage.classList.toggle('skills-open', on); b.setAttribute('aria-expanded', on); }
      b.addEventListener('mouseenter', function () { if (window.matchMedia('(hover: hover)').matches) { hover = true; reveal(true); } });
      b.addEventListener('mouseleave', function () { hover = false; reveal(pinned || document.activeElement === b); });
      b.addEventListener('focus', function () { reveal(true); });
      b.addEventListener('blur', function () { reveal(pinned || hover); });
      b.addEventListener('click', function () { pinned = !pinned; reveal(pinned || hover); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pinned = false; reveal(false); } });
    });
  }
  function topicLogHTML(c) {
    if (c.showcase && SPMAP[c.sid]) return promoLogHTML(c);
    var art = c.sid ? '<img src="' + SPRITES[c.sid] + '" alt="' + esc(c.title) + '">' : c.icon ? H.itemIcon(c.icon) + (c.icon === 'fruit1' ? H.itemIcon('fruit2') : '') : '';
    var open = c.go !== 'boss-clementi' || bossOpen('clementi');
    if (c.go === 'myfarm') open = farmOpen();
    return '<article class="log-card wide log-topic"><span class="tape r"></span><span class="chip log-tag">' + esc(c.tag) + '</span><h3>' + esc(c.title) + '</h3>' +
      (c.cover ? '<img class="log-topic-cover" src="' + esc(c.cover) + '" alt="' + esc(c.title) + '" loading="lazy">' : '') +
      (art ? '<div class="log-topic-art' + (c.icon ? ' items' : '') + '">' + art + '</div>' : '') +
      '<ul class="log-topic-list">' + c.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' +
      (c.go ? '<div class="soc-foot"><button type="button" class="btn primary" data-golog="' + esc(c.go) + '"' + (open ? '' : ' disabled') + '>' + esc(c.action) + '</button></div>' : '') +
      (!open ? '<p class="hint">' + (c.go === 'myfarm' ? '读完支线「伟大的种植园」后开放种植园' : '读完主线「降临芙罗拉」后开放挑战') + '</p>' : '') + '</article>';
  }
  function recentLogHTML() {
    var cards = logTopics().map(function (c) { return { key: c.key, tag: c.tag, title: c.title, text: c.summary || c.items[0] }; });
    cards.splice(5, 0, { key: '版本更新-基地全面翻新！', tag: '基地展示', title: '基地槽位与分页选宠', text: '全部槽位一览，空位添加精灵，已有精灵随时切换' });
    return '<article class="log-card wide log-recent"><span class="tape l"></span><span class="chip log-tag">近期重点</span><h3>本期更新</h3><p class="hint">新精灵、培养方式与玩法更新，点击查看</p>' +
      '<div class="log-highlights">' + cards.map(function (c) { return '<button type="button" class="log-highlight" data-logsel="' + esc(c.key) + '"><small>' + esc(c.tag) + '</small><b>' + esc(c.title) + '</b><span>' + esc(c.text) + '</span><em>查看详情 ›</em></button>'; }).join('') + '</div></article>';
  }
  var LOG_GROUPS = ['船员交流', '近期重点', '待领取', '精灵与挑战', '培养与基地', '活动与任务', '公告与交流'];
  function logGroupOf(t) {
    var ty = t.split('-')[0];
    if (ty === '限时领取') return '待领取';
    if (['获取精灵', '精灵推荐', 'BOSS挑战', '平衡调整', '新精灵', '挑战规则'].indexOf(ty) >= 0) return '精灵与挑战';
    if (['版本更新', '新玩法'].indexOf(ty) >= 0) return '培养与基地';
    if (['限时活动', '全服任务', '常驻活动', '新活动', '精灵王争霸赛'].indexOf(ty) >= 0) return '活动与任务';
    return '公告与交流';
  }
  function logEntries() {
    var E = [], add = function (t, h, group) { if (h) E.push({ t: t, h: h, group: group || logGroupOf(t) }); };
    var now = new Date(), on = mysteryTime();
    var wait = on ? '' : (function () { var t = new Date(now); t.setHours(MYSTERY.from, 0, 0, 0); var m = Math.max(0, Math.round((t - now) / 60000)); return '距离今天的活动开始还有 ' + Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分钟'; })();
    ['comp1'].forEach(function (id) { var G0 = TX.D.GIFTS[id]; if (G0 && !(acc.gifts && acc.gifts[id])) add('限时领取-' + G0.name, giftLogHTML(id)); });   // 还没领的礼包放在最上面（领完自动消失）；基地改版纪念礼包改在「基地全面翻新！」里领（2026-11-03）
    add('近期重点-本期更新', recentLogHTML(), '近期重点');
    logTopics().forEach(function (c) { add(c.key, topicLogHTML(c), c.group); });
    add('版本更新-基地全面翻新！', baseLogHTML());
    add('船员交流-QQ群', '<article class="log-card wide qq-card"><span class="tape l"></span><span class="tape r"></span><div class="qq-txt"><span class="chip log-tag">船员交流</span><h3>QQ 群：<b class="qq-no">' + QQ_GROUP + '</b></h3><p class="hint">攻略、组队切磋、bug 反馈、新精灵立绘抢先看，都在群里。</p></div><button type="button" class="btn primary" data-copyqq="1">复制群号</button></article>', '船员交流');
    add('新玩法-圣晶石召唤', summonLogHTML());
    add('获取精灵-陨石带的飞翼莱克', leibnizLogHTML());
    add('限时活动-明明教官的试炼', mmLogHTML());
    var war = ui.logWar === 'pw' ? 'pw' : 'kbw';
    add('全服任务-坎伯兰星保卫战', '<div class="fparts log-war" role="tablist">' + [['kbw', '坎伯兰星保卫战'], ['pw', '瘴气驱逐战']].map(function (x) { return '<button type="button" role="tab" class="tab' + (war === x[0] ? ' on' : '') + '" aria-selected="' + (war === x[0]) + '" data-logwar="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' + (war === 'pw' ? pwCardHTML('log') : kbwCardHTML('log')));
    add('获取精灵-旅行精灵叶子喵', travelLogHTML());
    add('获取精灵-冥岛的歌声', hornLogHTML());
    add('获取精灵-爱吃米饭的米饭火鸡', riceLogHTML());
    add('精灵推荐-' + PICK.title, pickHTML());
    // 其他公告：标题按卡片里的类型标签和标题自动拼
    [monChangesHTML(), contestLogHTML(), odoLogHTML(), coreLogHTML(), '<article class="log-card ev"><span class="tape l"></span><span class="chip log-tag">限时活动</span><h3>神秘精灵出没</h3>' +
        '<p>每天 <b>16:00–24:00</b>，在星际探索的任何场景，都有 <b>3%</b> 的概率刷出一只神秘精灵！</p><p class="hint">它是什么？只有遇到过的人才知道。</p>' +
        '<p class="log-st ' + (on ? 'on' : '') + '">' + (on ? '活动进行中，今天 24:00 结束' : wait) + '</p></article>',       (function () {   // 困难泰戈尔上线：按玩家进度提示下一步（不剧透隐藏特效）
        var h = levelOpen('tiger', 2), won = bossWon('tiger', 2), tip = won ? '你已经击败了困难难度的泰戈尔，日常挑战已开放。' : h ? '在荆楚号 · 襄阳 · 古城防卫部挑战。' : bossWon('tiger', 1) ? '' : bossOpen('tiger') ? '先击败普通难度的泰戈尔，困难难度就会开放。' : '读完荆楚号 · 襄阳 · 古城防卫部的支线「东北来的泰戈尔」后，就能开始挑战泰戈尔。';
        return '<article class="log-card next tiger-hard"><span class="tape l"></span><span class="chip log-tag">BOSS挑战</span><h3>泰戈尔 · 困难难度已上线</h3>' +
          '<div class="next-art"><img src="' + SPRITES.tagore + '" alt=""></div><p>古城防卫部的泰戈尔终于拿出了真本事！这是它最强的状态，来看看你的队伍能不能接住它的全力一击。</p>' +
          '<p>首次击败获得称号<b>「原力掌控者」</b>、泰戈尔性格药剂 ×3、累积经验 ×50,000，并开放日常挑战。</p><p class="hint">据说……它还藏着一手。' + tip + '</p>' +
          (h ? '<button type="button" class="btn" data-golog="boss-tiger">去挑战</button>' : '') + '</article>';
      })()].forEach(function (h) {
      if (!h) return; var tmp = document.createElement('div'); tmp.innerHTML = h;
      tmp.querySelectorAll('.log-card, .pt-card').forEach(function (el) { var tg = el.querySelector('.log-tag'), h3 = el.querySelector('h3'); add((tg ? tg.textContent.replace(/\s*·.*$/, '') : '公告') + '-' + (h3 ? h3.textContent.replace(/^🎁\s*/, '') : ''), el.outerHTML); });
    });
    add('更新公告-近期改动', changelogHTML());
    return LOG_GROUPS.reduce(function (out, group) { return out.concat(E.filter(function (x) { return x.group === group; })); }, []);
  }
  // 小红点（2026-11-02）：航行日志没读过的条目、飞船终端里可以领取 / 免费的东西
  function logKeyOf(t) { return (t === '更新公告-近期改动' || t === '近期重点-本期更新') && typeof CHANGELOG !== 'undefined' && CHANGELOG[0] ? t + '|' + CHANGELOG[0].date + CHANGELOG[0].title : t; }
  function logRead() { return acc.logRead || (acc.logRead = {}); }
  var LOG_KEYS = null;   // 上次算出来的全部条目（算航行日志的小红点用）
  function logUnread() { if (!acc) return 0; if (!LOG_KEYS) { try { LOG_KEYS = logEntries().map(function (x) { return logKeyOf(x.t); }); } catch (e) { LOG_KEYS = []; } } var R = logRead(); return LOG_KEYS.filter(function (k) { return !R[k]; }).length; }
  function logMarkRead(t) { var k = logKeyOf(t), R = logRead(); if (!R[k]) { R[k] = Date.now(); save(); navDots(); } }
  function renderLog() {
    var host = $('pg-log'), oldNav = host.querySelector('.log-nav'), oldView = host.querySelector('.log-view'), oldTab = host.querySelector('.log-nv.on');
    var navScroll = oldNav ? oldNav.scrollTop : 0, viewScroll = oldView ? oldView.scrollTop : 0;
    var E = logEntries(), sel = E.filter(function (x) { return x.t === ui.logSel; })[0] ? ui.logSel : E[0].t;
    ui.logSel = sel; LOG_KEYS = E.map(function (x) { return logKeyOf(x.t); });
    logMarkRead(sel);
    var group = '';
    $('pg-log').innerHTML = '<div class="log-split"><nav class="log-nav" role="tablist" aria-label="航行日志">' + E.map(function (x) { var p = x.t.split('-'), ty = p.length > 1 ? p.shift() : '', nm = p.join('-'), on = x.t === sel, heading = group === x.group ? '' : '<div class="log-group" role="presentation">' + esc(x.group) + '</div>'; group = x.group; return heading + '<button type="button" role="tab" class="log-nv' + (on ? ' on' : '') + '" aria-selected="' + on + '" data-logsel="' + esc(x.t) + '">' + (ty ? '<small>' + esc(ty) + '</small>' : '') + '<b>' + esc(nm) + '</b>' + (!logRead()[logKeyOf(x.t)] && x.t !== sel ? '<i class="red-dot" aria-label="未读"></i>' : '') + '</button>'; }).join('') + '</nav>' +
      '<div class="log-view" tabindex="0" role="region" aria-label="日志内容">' + E.map(function (x) { return '<section class="log-sec" data-logsec="' + esc(x.t) + '"' + (x.t === sel ? '' : ' hidden') + '>' + x.h + '</section>'; }).join('') + '</div></div>';
    wireLogPromos(host);
    host.querySelector('.log-nav').scrollTop = oldTab && oldTab.dataset.logsel === sel ? navScroll : 0;
    if (oldTab && oldTab.dataset.logsel === sel) host.querySelector('.log-view').scrollTop = viewScroll;
  }
  $('pg-log').addEventListener('click', function (e) {
    var route = e.target.closest('[data-logroute]'); if (route) { wikiSourceGo(route.dataset.logroute); return; }
    var b = e.target.closest('[data-logsel]');
    if (b) { ui.logSel = b.dataset.logsel; logMarkRead(ui.logSel); [].forEach.call(document.querySelectorAll('#pg-log .log-nv'), function (x) { var on = x.dataset.logsel === ui.logSel; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); if (on) { var rd = x.querySelector('.red-dot'); if (rd) rd.remove(); } }); [].forEach.call(document.querySelectorAll('#pg-log .log-sec'), function (x) { x.hidden = x.dataset.logsec !== ui.logSel; }); var v = document.querySelector('#pg-log .log-view'); if (v) v.scrollTop = 0; return; }
    var w = e.target.closest('[data-logwar]'); if (w) { ui.logWar = w.dataset.logwar; renderLog(); return; }
  });
  /* 航行日志（2026-11-01）：各个内容先显示成小板块，点开才是完整面板；完整的卡片放在隐藏的 #log-store 里
   * （很多卡片会按 id 原地刷新，所以打开面板时把卡片节点搬进面板，关掉再搬回去）。更新公告放在最下面，只显示最新一条的摘要 */
  var LOG_OPEN = null;
  function logKey(el) { var h = el.querySelector('h3'); return (h ? h.textContent : '') + '|' + el.className; }
  function logTiles() {
    var st = $('log-store'), box = $('log-tiles'); if (!st || !box) return;
    var cards = Array.prototype.filter.call(st.children, function (el) { return el.classList.contains('log-card') && !el.classList.contains('changelog'); });
    box.innerHTML = cards.map(function (el, i) {
      var tag = el.querySelector('.log-tag'), h = el.querySelector('h3'), img = el.querySelector('img'), lst = el.querySelector('.log-st');
      var ttl = h ? h.textContent : '', hot = /限时|新活动|全服|争霸|领取/.test(tag ? tag.textContent : '');
      return '<button type="button" class="log-tile' + (hot ? ' hot' : '') + '" data-logi="' + i + '"><span class="chip log-tag">' + esc(tag ? tag.textContent : '公告') + '</span>' +
        (img && img.getAttribute('src') ? '<img src="' + esc(img.getAttribute('src')) + '" alt="">' : '') + '<b>' + esc(ttl) + '</b>' + (lst ? '<small>' + esc(lst.textContent) + '</small>' : '') + '<span class="lt-go" aria-hidden="true">›</span></button>';
    }).join('');
    box._cards = cards;
    if (LOG_OPEN) { var hit = cards.concat(Array.prototype.slice.call(st.querySelectorAll('.changelog'))).filter(function (el) { return logKey(el) === LOG_OPEN; })[0]; LOG_OPEN = null; if (hit) logOpen(hit, true); }
  }
  function logOpen(el, quiet) {
    logClose(); LOG_OPEN = logKey(el);
    var ov = document.createElement('div'); ov.className = 'log-panel' + (quiet ? ' quiet' : ''); ov.id = 'log-panel'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="log-panel-box"><button type="button" class="btn ghost lp-x" data-logx="1" aria-label="关闭">✕</button></div>';
    $('pg-log').appendChild(ov); ov.firstChild.appendChild(el);
  }
  function logClose() {
    var ov = $('log-panel'); if (!ov) return; var el = ov.querySelector('.log-card'), st = $('log-store');
    if (el && st) st.appendChild(el); ov.remove(); LOG_OPEN = null;
  }
  function changelogMini() {
    var L = typeof CHANGELOG !== 'undefined' ? CHANGELOG : []; if (!L.length) return '';
    var c = L[0];
    return '<div class="cl-mini"><span class="chip log-tag">更新公告</span><b>' + esc(c.title) + '</b><span class="cl-mini-d">' + esc(c.date) + '</span>' +
      '<span class="cl-mini-t">' + esc(c.items.slice(0, 2).join('；')) + (c.items.length > 2 ? '……' : '') + '</span><button type="button" class="btn ghost" data-clall="1">查看全部</button></div>';
  }
  $('pg-log').addEventListener('click', function (e) {
    var t = e.target.closest('[data-logi]'); if (t) { var c = ($('log-tiles') || {})._cards; if (c && c[+t.dataset.logi]) logOpen(c[+t.dataset.logi]); return; }
    if (e.target.closest('[data-clall]')) { var cl = document.querySelector('#log-store .changelog'); if (cl) logOpen(cl); return; }
    if (e.target.closest('[data-logx]') || (e.target.classList && e.target.classList.contains('log-panel'))) { logClose(); return; }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('log-panel')) logClose(); });
  /* ---------- 竞技代币商店（2026-10-14） ----------
   * 竞技代币：平衡排位每天前 10 局每局掉 20 个。商店在竞技对战 · 平衡排位的段位卡里打开（弹窗）。
   * 卖的都是精灵道具，买到后放进储存箱，在储存箱或精灵资料里使用。 */
  var TOKEN_SHOP = TX.D.TOKEN_SHOP;   // 商品和价格在 js/engine/tx.js
  function tokens() { return (acc && acc.tokens) || 0; }
  function tokenBarHTML() {
    if (!ready()) return '';
    return '<div class="tk-bar"><span class="tape l"></span><span class="tk-coin" aria-hidden="true">代</span><span class="tk-txt"><b>竞技代币 ' + fmt(tokens()) + '</b><small>平衡排位每天前 ' + RANK_EXP_N + ' 局每局掉落 ' + RANK_TOKEN + ' 个，可以兑换天赋药剂、学习力合剂、成长果实等</small></span>' +
      '<button type="button" class="btn primary" data-tkshop="1">竞技代币商店</button></div>';
  }
  var tkQty = {};
  function tokenShopHTML() {
    var bal = tokens();
    return '<span class="tape l"></span><span class="tape r"></span><span class="step">荆楚号 · 孝感大厅</span><h2>竞技代币商店</h2>' +
      '<div class="shop-bal tk-bal">持有竞技代币 <b>' + fmt(bal) + '</b><span class="hint">兑换的道具放进储存箱，在储存箱或精灵资料里使用</span></div>' +
      '<div class="tk-list">' + TOKEN_SHOP.map(function (T) {
        var it = USE_ITEMS[T.k], q = tkQty[T.k] || 1, cost = T.price * q, ok = bal >= cost;
        return '<article class="tk-it"><div class="si-txt"><b>' + esc(it.name) + '</b><p class="hint">' + esc(shortD(it)) + '</p><p class="si-own">持有 <b>' + (acc.items[T.k] || 0) + '</b></p></div>' +
          '<div class="si-buy"><span class="si-price">' + T.price + ' <small>代币</small></span>' +
          '<div class="qty"><button type="button" class="btn ghost" data-tkq="' + T.k + '" data-d="-1" aria-label="减少"' + (q <= 1 ? ' disabled' : '') + '>−</button><span aria-live="polite">' + q + '</span><button type="button" class="btn ghost" data-tkq="' + T.k + '" data-d="1" aria-label="增加"' + (q >= 20 ? ' disabled' : '') + '>+</button></div>' +
          '<button type="button" class="btn primary" data-tkbuy="' + T.k + '"' + (ok ? '' : ' disabled') + '>' + (ok ? '兑换 · ' + cost : '代币不足') + '</button></div></article>';
      }).join('') + '</div>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-tkx="1">关闭</button></div>';
  }
  function openTokenShop() {
    if (!ready() || $('tkshop')) return;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'tkshop';
    var box = document.createElement('div'); box.className = 'soc-box mailbox tkshop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '竞技代币商店');
    d.appendChild(box); document.body.appendChild(d);
    function draw() { var L0 = box.querySelector('.tk-list'), y = L0 ? L0.scrollTop : 0; box.innerHTML = tokenShopHTML(); var L1 = box.querySelector('.tk-list'); if (L1) L1.scrollTop = y; }   // 点 +1 等重画时保持列表的滚动位置
    function close() { d.remove(); if (window.HSBATTLE && HSBATTLE.renderMode && $('battle').hidden) HSBATTLE.renderMode(); }
    draw();
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-tkx]')) { close(); return; }
      var t;
      if ((t = e.target.closest('[data-tkq]'))) { var k0 = t.dataset.tkq; tkQty[k0] = Math.max(1, Math.min(20, (tkQty[k0] || 1) + +t.dataset.d)); draw(); return; }
      if ((t = e.target.closest('[data-tkbuy]')) && !t.disabled) {
        var k = t.dataset.tkbuy, T = TOKEN_SHOP.filter(function (x) { return x.k === k; })[0], q = tkQty[k] || 1, cost = T ? T.price * q : 0;
        if (!T || tokens() < cost) return;
        txRun('token', { k: k, n: q }, function (r) {
          tkQty[k] = 1; if (d.isConnected) draw();
          toast('兑换成功：' + itemName(k) + ' ×' + r.n + '，消耗 ' + r.cost + ' 竞技代币。已放进储存箱。');
        });
      }
    });
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-tkshop]')) openTokenShop(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('tkshop')) $('tkshop').remove(); });

  // 排位赛季的段位奖励表：显示在竞技对战 · 平衡排位的段位卡下面（battle-ui.js 通过 HSACC.rankRwHTML 调用）
  function rankRwHTML() {
    if (!ready()) return '';
    var best = rankBest(), rec = rankRec(), gotN = 0, allN = 0;
    var rows = RANK_RW.map(function (R, r) {
      if (!R) return '';
      var got = rec.got[r]; allN++; if (got) gotN++;
      return '<tr class="' + (got ? 'got' : r <= best ? 'ok' : '') + (R.gift ? ' big' : '') + '"><td>' + RANKS[r] + '</td><td>累积经验 ×' + fmt(R.exp) + '，能量 ×' + fmt(R.energy) + '，称号「' + titleName(R.title) + '」' + (R.items ? '，' + itemsText(R.items) : '') + (R.gift ? '，<b class="red">' + R.gift.map(function (g) { return form(g).name + ' LV' + g.lv; }).join('、') + '</b>' : '') + '</td><td>' + (got ? '已领取' : '未达成') + '</td></tr>';
    }).join('');
    return '<details class="rk-rw" open><summary><b>排位赛季 ' + SEASON + ' · 首次达到段位的奖励</b><span class="hint">已领取 ' + gotN + ' / ' + allN + '</span></summary>' +
      '<p>本赛季最高段位：<b>' + rankFull(best, (function () { try { var r = fixRank(JSON.parse(localStorage.getItem('hs-rank-v1') || 'null')); return r && r.bestDv; } catch (e) { return 0; } })()) + '</b>。每个段位第一次达到时发放一次，并获得赛季称号（如「S2翡翠」）；<b>首次达到星耀段位赠送1张S2精灵兑换券，小月亮与凶骨暂时绝版</b>。</p>' +
      '<table class="rank-rw"><thead><tr><th>段位</th><th>奖励</th><th>状态</th></tr></thead><tbody>' + rows + '</tbody></table></details>';
  }
  $('pg-log').addEventListener('click', function (e) {
    var c = e.target.closest('[data-dclaim]'); if (c) { claimDaily(+c.dataset.dclaim, renderLog); return; }
    if (e.target.closest('[data-gocore]')) { ex.planet = 'jingchu'; go('explore'); teleport('宜昌'); return; }
    var ml = e.target.closest('[data-mmlog]'); if (ml) { var mk = ml.dataset.mmlog; if (mk === 'task') { ex.planet = 'jingchu'; go('explore'); teleport('襄阳'); return; } ex.mmFrom = page === 'holo' ? 'holo' : mk === 'gacha' ? 'log' : 'arena'; ex.view = mk === 'gacha' ? 'mmGacha' : 'mmArena'; go('explore'); renderExplore(); return; }
    if (e.target.closest('[data-gosarena]')) { goContest(); return; }
    var hd = e.target.closest('[data-hornday]'); if (hd && !hd.disabled && ready() && !hornDayGot()) { txRun('hornDay', {}, function (r) { toast('领取了赫菲角片 ×' + r.n + '，已放入储存箱。'); renderLog(); }); return; }
    var ap = e.target.closest('[data-avpick]');
    if (ap && !ap.disabled && AV.data) {
      var k = ap.dataset.avpick, P = AV.picks || (AV.picks = []), i = P.indexOf(k);
      if (i >= 0) P.splice(i, 1); else if (P.length >= AV.data.max) { toast('最多只能选 ' + AV.data.max + ' 只，先取消一只吧。'); return; } else P.push(k);
      avDraw(); return;
    }
    if (e.target.closest('[data-avsend]') && AV.data && !AV.busy) {
      AV.busy = true;
      CLOUD.api('POST', '/api/artvote', { picks: AV.picks || [] }).then(function (r) {
        AV.busy = false;
        if (r._code !== 200) { toast(r.error || '投票失败'); return; }
        AV.data = r; AV.picks = r.mine.slice(); avDraw(); toast(r.mine.length ? '投票成功！截止前还可以修改。' : '已经撤回了你的投票。');
      }).catch(function () { AV.busy = false; toast('连不上服务器，稍后再试'); });
      return;
    }
    var lr = e.target.closest('[data-logroom]'); if (lr) { ui.logRoom = lr.dataset.logroom; var lv0 = document.querySelector('.log-view'), lsc = lv0 ? lv0.scrollTop : 0; renderLog(); var lv1 = document.querySelector('.log-view'); if (lv1) lv1.scrollTop = lsc; return; }   // 基地翻新：切换宣传图
    var g = e.target.closest('[data-golog]'); if (g) { if (g.dataset.golog === 'boss-barren') { ex.view = 'boss'; ex.boss = 'barren'; go('explore'); return; } if (g.dataset.golog === 'boss-odo') { ex.view = 'boss'; ex.boss = 'odo'; go('explore'); return; }
      if (g.dataset.golog === 'christmas') { go('christmas'); return; }
      if (g.dataset.golog === 'hotpot') { HSACC.goHotpot(false); return; }
      if (g.dataset.golog === 'graduation') { HSACC.goGraduation(); return; }
      if (g.dataset.golog === 'tenerife') { openEarthPlace('tenerife'); return; }
      if (g.dataset.golog === 'boss-clementi') { if (!bossOpen('clementi')) return; ex.view = 'boss'; ex.boss = ex.bossK = 'clementi'; ex.bossD = 0; ex.planet = 'pompeii'; go('explore'); return; }
      if (g.dataset.golog === 'boss-list') { ex.view = 'bosshub'; go('explore'); return; }
      if (g.dataset.golog === 'myfarm') { HSACC.goFarm(); return; }
      if (g.dataset.golog === 'endless') { ex.view = 'endless'; ex.planet = 'station'; go('explore'); return; }
      if (g.dataset.golog === 'summon') { ex.view = 'summon'; ex.planet = 'jingchu'; go('explore'); return; }
      if (g.dataset.golog === 'myhome') { ex.view = 'home'; ex.area = '天门'; ex.planet = 'jingchu'; go('explore'); renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
      if (g.dataset.golog === 'flora-catch') { planetMapEnter('flora', null, null, 'map'); return; }
      if (g.dataset.golog === 'travelcat') { guideGo('travelcat', 'story'); return; }
      if (g.dataset.golog === 'boss-tiger') { ex.view = 'boss'; ex.boss = 'tiger'; ex.bossK = 'tiger'; ex.bossD = 2; go('explore'); return; } go(g.dataset.golog); }
  });

  /* ---------- BOSS：常驻在舰上部门或星球上，可反复挑战；每个BOSS分几档难度 ----------
   * lv：各档难度，按顺序解锁（open 返回是否开放）。boss 是BOSS的特殊能力，规则写在 js/engine/battle.js 的 BOSS_FX 里：
   *   noStatus 免疫异常状态 · feud 东北的纷争（物攻 +30%） · ne 来东北试试 · dr 星球聚能（减伤比例） · mia 瘴气领域 · puppet 瘴毒傀儡 · pp BOSS技能的 PP
   * 战绩存在 acc.bosses[记录名]：简单难度沿用BOSS id（兼容旧存档），其他难度是「id:序号」，日常挑战是「id:w」 */
  // BOSS、日常挑战、属性日常挑战的数据和规则在 js/engine/pve.js（服务器和浏览器共用，2026-10-25）
  var ONLY3 = PVE.ONLY3, BOSSES = PVE.BOSSES, BOSS_CRY = PVE.BOSS_CRY, WEEKLIES = PVE.WEEKLIES;
  function wkKey(W) { return PVE.wkKey(W); }   // 战绩：困难难度沿用原来的「id:w」，简单、普通是「id:w0」「id:w1」
  function wkOpen(W) { return PVE.wkOpen(acc, W); }
  function curWk() { var W = WEEKLIES[ex.wk | 0]; return wkOpen(W) ? W : WEEKLIES.filter(wkOpen)[0] || WEEKLIES[0]; }
  /* ---------- 属性日常挑战（2026-10-20）：草、水、火、冰、电各一个BOSS，和泰戈尔、荒芜的日常挑战并列 ----------
   * BOSS 每周（北京时间周一 0 点）从该属性的野生精灵里随机抽一种（最终形态），分简单 / 普通 / 困难三档，都能直接挑战；
   * 获胜消耗 1 枚挑战许可（和其他日常挑战共用），掉落对应属性的特产。战绩存在 acc.bosses['ewk_属性:难度'] */
  var EWK = PVE.EWK;
  function wkNum(t) { return PVE.wkNum(t); }   // 按北京时间的周一分周
  function ewkPool(t) { return PVE.ewkPool(t); }
  function ewkType(t) { return PVE.ewkType(t); }
  function ewkSid(t) { return PVE.ewkSid(t, Date.now()); }
  function ewkBg(sid) { if (/^(leaf|squid|shroom)$/.test(sid) && BG.field) return BG.field;   // 地球挑战：放地球的操场
    for (var i = 0; i < WILD_REGIONS.length; i++) { var R = WILD_REGIONS[i]; if ((WILD[R.pool] || []).some(function (w) { return w.sid === sid; }) && R.bgs && BG[R.bgs[0]]) return BG[floraBg(R.bgs[0])]; } return null; }
  function ewkLeft() { var end = (wkNum(Date.now()) + 1) * 7 - 3, ms = end * 86400000 - 8 * 3600e3 - Date.now(), h = Math.max(0, Math.floor(ms / 3600000)); return h >= 24 ? Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时' : h + ' 小时'; }
  function ewkLabel(T) { return T.label || (T.team ? '地球挑战' : T.t + '系日常挑战'); }
  function ewkName(T, sid) { return T.team ? T.team.map(function (x) { return SPMAP[x].name; }).join(' · ') : SPMAP[sid].name; }
  function challengeEntry(attrs, name, subtitle, sids, locked, lockText) {
    return '<button type="button" class="challenge-entry' + (locked ? ' locked' : '') + '" ' + attrs + (locked ? ' disabled title="' + esc(lockText || '暂未开放') + '"' : '') + '><span class="challenge-entry-art' + (sids.length > 1 ? ' trio' : '') + '">' + sids.map(function (sid) { return '<img src="' + SPRITES[sid] + '" alt="">'; }).join('') + '</span><b>' + esc(name) + '</b><small>' + esc(locked ? '未解锁' : subtitle) + '</small></button>';
  }
  function dailyPermitHTML(pn) {
    return '<details class="challenge-permits"><summary class="challenge-permit-count"><span aria-hidden="true" class="challenge-permit-icon">🎫</span><span>挑战许可</span><strong>' +
      pn + '<small>/' + PERMIT.max + '</small></strong></summary><div class="challenge-permit-note"><span>' + permitNext() +
      '</span><small>获胜消耗1枚 · 每12小时恢复1枚</small></div></details>';
  }
  function ewkCardHTML() {
    return EWK.types.map(function (T) {
      var sid = ewkSid(T.t); if (!sid) return '';
      return challengeEntry('data-ewk="' + T.t + '"', T.label || (T.team ? '地球挑战' : T.t + '系挑战'), T.team ? '初始精灵联战' : SPMAP[sid].name, T.team || [sid]);
    }).join('');
  }
  var PERMIT = PVE.PERMIT;   // 每 12 小时恢复 1 枚，最多 24 枚
  function recKey(k, d) { return PVE.recKey(k, d); }
  function bossRec(k, d) { return PVE.bossRec(acc, k, d); }
  function bossWon(k, d) { return PVE.bossWon(acc, k, d); }
  function bossVisible(k) { return PVE.bossVisible(acc, k); }
  function bossOpen(k) { return levelOpen(k, 0); }
  function levelOpen(k, d) { return PVE.levelOpen(acc, k, d, Date.now()); }
  // 默认选中：已开放的难度里第一档还没击败的；都击败了就选最高档
  function bossSel(k) {
    var B = BOSSES[k], d = ex.bossK === k ? ex.bossD : -1;
    if (d >= 0 && d < B.lv.length && levelOpen(k, d)) return d;
    for (var i = 0; i < B.lv.length; i++) if (levelOpen(k, i) && !bossWon(k, i)) return i;
    for (var j = B.lv.length - 1; j >= 0; j--) if (levelOpen(k, j)) return j;
    return 0;
  }
  function bossWhere(B) { return B.dept ? DEPTS[B.dept][0] : planetOf(B.planet).name + ' · ' + regionById(B.region).name + (B.fieldScene ? ' · ' + BG_NAME[B.fieldScene] : ''); }
  function weeklyOpen() { return PVE.weeklyOpen(acc); }
  // 挑战许可：第一次开放日常挑战时送 1 枚，之后每 12 小时恢复 1 枚
  function permits() { var o = JSON.stringify(acc.permit || null), n = PVE.permits(acc, Date.now()); if (JSON.stringify(acc.permit || null) !== o) save(); return n; }
  function permitNext() { var n = permits(); if (n >= PERMIT.max) return '已满'; var ms = Math.max(0, acc.permit.t + PERMIT.every - Date.now()), m = Math.ceil(ms / 60000); return '下一枚 ' + Math.floor(m / 60) + ' 小时 ' + (m % 60) + ' 分后恢复'; }
  function bossSpots(n) {
    return Object.keys(BOSSES).filter(function (k) { return BOSSES[k].dept === n; }).map(function (k) {
      var B = BOSSES[k], open = bossOpen(k), won = B.lv.filter(function (L, i) { return bossWon(k, i); }).length;
      var opened = B.lv.filter(function (L, i) { return levelOpen(k, i); }).length;
      return '<button type="button" class="mk shop boss' + (open ? '' : ' locked') + '"' + (open ? ' data-boss="' + k + '"' : ' disabled') + ' style="left:' + B.pos[0] + '%;top:' + B.pos[1] + '%"><span class="mk-dot">' + (open ? 'B' : '锁') + '</span><span class="mk-lab"><b>BOSS · ' + B.name + '</b><small>' +
        (open ? B.lv.slice(0, opened).map(function (L) { return L.diff; }).join(' / ') + (won ? ' · 已击败 ' + won + ' 档' : '') : B.lv[0].lockText) + '</small></span></button>';
    }).join('');
  }
  // SECRET_FX：第一次发动前只显示「？？？」的隐藏BOSS特效（触发后 acc.seenFx[键名] 会被 HSEV('bossfx',...) 记下）
  var SECRET_FX = PVE.SECRET_FX;   // 2026-10-24 起所有BOSS特性都是第一次发动前显示「？？？」（见 fxRules）
  // 2026-10-24：特性改成第一次发动前显示「？？？」之前就挑战过的BOSS难度，它的特性视为都见过了（第二形态之类的隐藏特效除外）
  function seedSeenFx() { if (PVE.seedSeenFx(acc, Date.now())) save(); }
  try { Object.defineProperty(window, 'HS_SEENFX', { get: function () { return acc && acc.seenFx; }, configurable: true }); } catch (e) {}
  function fxRules(L) {
    seedSeenFx();
    var fake = { boss: Object.assign({}, L.boss || {}, { rebirthKnown: !!(acc.seenFx && acc.seenFx.rebirth) }), hp: L.hp }, out = [];   // 没打出过第二形态时，和第二形态有关的说明全部隐藏
    if (L.only) out.push(['【元素亲和】', '只有' + L.only.join('、') + '系技能才能命中它']);
    if (L.boss) BOSS_FX.forEach(function (f) {
      if (!L.boss[f.k]) return;
      if (!(acc.seenFx && acc.seenFx[f.k])) { out.push(['【？？？】', '尚未揭晓。打一场看看它会什么……']); return; }
      out.push(['【' + (f.nm ? f.nm(fake) : f.h) + '】', f.d(fake).split('\n')[0]]);
    });
    var pastKnown = !!(acc.seenFx && acc.seenFx.past);
    if (L.boss && L.boss.past && pastKnown) ['eternal', 'relive', 'sy'].forEach(function (k) { var f = BOSS_FX.filter(function (x) { return x.k === k; })[0]; out.push(['复活后 · 【' + f.h + '】', f.d(fake)]); });
    if (L.boss && L.boss.clementiHard) {
      out.push(['双管体力', '第一管3460，第二管5813；击破第一管后进入第二乐章']);
      if (acc.seenFx && acc.seenFx.tuningMaster) ['tuningMaster', 'concerto', 'maestro'].forEach(function (k) { var f = BOSS_FX.filter(function (x) { return x.k === k; })[0]; out.push(['第二管 · 【' + f.h + '】', f.d(fake)]); });
      else out.push(['第二乐章', '击破第一管体力后，见证真正的名手之道']);
    }
    return out;
  }
  function rewardText(R) {
    var a = [];
    if (R.mon) a.push(form(R.mon).name + ' LV' + R.mon.lv);
    if (R.emblem) a.push(EMBLEMS[R.emblem].n);
    if (R.title) a.push('称号「' + titleName(R.title) + '」');
    if (R.items) for (var k in R.items) a.push(itemName(k) + ' ×' + R.items[k]);
    if (R.exp) a.push('累积经验 ×' + fmt(R.exp));
    if (R.bgm) a.push('基地音乐「' + bgmName(R.bgm) + '」');
    if (R.later) a.push('奖励将在之后添加');
    return a.join('、');
  }
  // 星际探索 · BOSS挑战：所有BOSS集中在这里，点进去就是各自的BOSS页
  function renderBossHub() {
    var cards = Object.keys(BOSSES).filter(bossVisible).map(function (k) {
      var B = BOSSES[k], open = bossOpen(k);
      return challengeEntry('data-boss="' + k + '" data-from="hub"', B.name, bossWhere(B), [B.sid], !open, B.lv[0].lockText);
    }).join('');
    $('pg-explore').innerHTML = '<section class="challenge-page"><div class="crumb"><button type="button" class="btn ghost" id="ex-back">‹ 返回飞船终端</button><b>BOSS挑战</b></div><div class="challenge-scroll"><div class="challenge-grid">' + cards + '</div></div></section>';
  }
  function renderChallengeDetail(v) {
    $('pg-explore').innerHTML = '<section class="challenge-page boss-detail-page"><div class="crumb">' + v.back +
      '<b title="' + esc(v.title) + '">' + esc(v.title) + '</b>' + (v.permits == null ? '' : dailyPermitHTML(v.permits)) +
      '<button type="button" class="btn boss-guide-open" data-boss-guide aria-haspopup="dialog">玩家攻略</button></div>' +
      v.tabs + '<div class="boss-detail-content">' +
      '<article class="boss-card"><span class="tape l"></span><div class="boss-art">' + v.art + '</div>' +
      '<div class="boss-txt" tabindex="0" role="region" aria-label="' + esc(v.name) + '详情">' +
      '<span class="chip boss-diff d' + v.d + '">' + esc(v.badge) + '</span><h3>' + esc(v.name) + '</h3><p class="hint">' + esc(v.description) + '</p>' +
      '<section class="boss-traits" aria-label="特性"><b>特性</b>' + (v.effects.length ? '<div id="boss-effect-icons" class="boss-effect-icons"></div>' : '<span class="hint">暂无额外特性</span>') + '</section>' +
      '<ul class="boss-rules"><li><b>等级</b>LV' + v.lv + '</li><li><b>体力</b>' + v.hp + '</li>' +
      '<li><b>奖励</b>' + v.reward + '</li><li><b>战绩</b>' + (v.rec.wins || 0) + ' 胜 / ' + (v.rec.tries || 0) + ' 次挑战</li></ul>' +
      '<p class="hint">' + esc(v.hint) + '</p></div></article></div>' +
      '<footer class="boss-detail-actions">' + v.button + '</footer></section>';
    if (v.effects.length) H.battleStatuses($('boss-effect-icons'), v.effects.map(function (r) { return { k:'ab', t:r[0], h:r[0], d:r[1] }; }));
    if (H.updateBattleEffect) H.updateBattleEffect();
  }
  function renderBoss(weekly) {
    var WK = weekly ? curWk() : null, k = ex.boss, B = BOSSES[k], d = weekly ? WK.d : bossSel(k), L = B.lv[d], won = bossWon(k, d);
    var rec = (acc.bosses && acc.bosses[recKey(k, weekly ? wkKey(WK) : d)]) || {}, open = weekly ? weeklyOpen() : levelOpen(k, d), pn = weekly ? permits() : 0;
    var tabs = weekly ? '<div class="fparts boss-tabs" role="tablist">' + WEEKLIES.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].boss === k; }).map(function (p) {
      var op = wkOpen(p[0]), on = p[0] === WK;
      return '<button type="button" role="tab" class="tab' + (on ? ' on' : '') + (op ? '' : ' lock') + '" aria-selected="' + on + '"' + (op ? ' data-wkd="' + p[1] + '"' : ' disabled title="先击败' + B.lv[p[0].d].diff + '难度的' + B.name + '"') + '>' + (op ? '' : '🔒 ') + B.lv[p[0].d].diff + (bossWon(k, wkKey(p[0])) ? ' ✓' : '') + '</button>';
    }).join('') + '</div>' : '<div class="fparts boss-tabs" role="tablist">' + B.lv.map(function (x, i) {
      var op = levelOpen(k, i);
      return '<button type="button" role="tab" class="tab' + (i === d ? ' on' : '') + (op ? '' : ' lock') + '" aria-selected="' + (i === d) + '"' + (op ? ' data-bossd="' + i + '"' : ' disabled title="' + esc(x.lockText) + '"') + '>' + (op ? '' : '🔒 ') + x.diff + (bossWon(k, i) ? ' ✓' : '') + '</button>';
    }).join('') + '</div>';
    var rw = weekly ? '每次击败获得累积经验 ×' + fmt(WK.exp) + '、' + rwList({ items: WK.item }).join('、') + (WK.cry ? '、' + itemName('m_mcry') + ' ×' + WK.cry[0] + '–' + WK.cry[1] : '') + '，并随机掉落 ' + WK.drops.map(dropName).join(' / ') + ' 之一'
      : (won ? '已领取（首次击败：' + rewardText(L.reward) + '）；再次击败只获得经验和学习力' : '首次击败：' + rewardText(L.reward) + '；另有经验和学习力');
    var btn = weekly ? '<button type="button" class="btn primary" data-weeklygo="1"' + (pn > 0 ? '' : ' disabled') + '>开始挑战</button>'
      : open ? '<button type="button" class="btn primary" data-bossgo="' + k + '" data-d="' + d + '">开始挑战</button>' : '<button type="button" class="btn" disabled>' + esc(L.lockText) + '</button>';
    renderChallengeDetail({
      back: '<button type="button" class="btn ghost" id="boss-back">‹ 返回' + esc(weekly ? '日常挑战' : ex.bossFrom === 'hub' ? 'BOSS挑战' : bossWhere(B)) + '</button>',
      title: (weekly ? '日常挑战 · ' : 'BOSS · ') + B.name, name: B.name, permits: weekly ? pn : null, tabs: tabs,
      art: '<img src="' + BG[floraBg(B.bg)] + '" alt="" class="boss-bg"><img src="' + SPRITES[B.sid] + '" alt="' + esc(B.name) + '" class="boss-mon">',
      d: d, badge: (weekly ? '日常挑战 · ' : '') + L.diff + '难度', description: B.d, effects: fxRules(L),
      lv: L.lv, hp: L.hpText || fmt(L.hp), reward: rw, rec: rec, button: btn,
      hint: (weekly && srvMode() ? '开打前可以选择好友的助战精灵和出战顺序（精灵来自' + tName(acc.active) + '）。' : '会使用你当前的出战配队（' + tName(acc.active) + '）。') +
        (L.only ? '记得带上会' + L.only.join('、') + '系技能的精灵。' : '') + '对战中可以使用补药。'
    });
  }
  /* ---------- 挑战攻略板（每个项目和难度一块，服务器见 server/bossboard.js）----------
   * 已通过的玩家（服务器从存档里读）、攻略留言（通过后才能发，每人一条，1~5 星评分）、赞 / 踩 / 欢乐 */
  var BS_MAX = 500;
  function bsOnline() { return !!(window.CLOUD && CLOUD.user && CLOUD.user()); }
  function openBossGuide() {
    if ($('boss-guide-dialog')) return;
    var mode = ex.view === 'ewk' ? 'element' : ex.view === 'weekly' ? 'weekly' : 'boss';
    var k = mode === 'element' ? ex.ewkT : ex.boss;
    var d = mode === 'element' ? ex.ewkD | 0 : mode === 'weekly' ? curWk().d : bossSel(k);
    var diff = (mode === 'element' ? EWK : BOSSES[k]).lv[d].diff;
    var title = mode === 'element' ? ewkLabel(ewkType(k)) : (mode === 'weekly' ? '日常挑战 · ' : '') + BOSSES[k].name;
    var key = mode + ':' + k + ':' + d;
    if (!ex.bs || ex.bs.key !== key) ex.bs = { key:key, params:{ mode:mode, k:k, d:d }, diff:diff, data:null, edit:false, stars:0, draft:null };
    var dialog = document.createElement('dialog');
    dialog.id = 'boss-guide-dialog';
    dialog.className = 'boss-guide-dialog';
    dialog.setAttribute('aria-labelledby', 'boss-guide-title');
    dialog.innerHTML = '<header class="boss-guide-head"><div><h2 id="boss-guide-title">玩家攻略</h2><p class="hint">' + esc(title + ' · ' + diff + '难度') + '</p></div>' +
      '<button type="button" class="btn ghost" data-bsguideclose autofocus>关闭</button></header>' +
      '<section class="bsoc" id="bsoc" data-bskey="' + esc(key) + '"><p class="hint" role="status">读取攻略中……</p></section>' +
      '<div class="boss-guide-feedback" role="status"></div>';
    dialog.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === dialog || e.target.closest('[data-bsguideclose]')) dialog.close();
      else bsocClick(e);
    });
    dialog.addEventListener('input', function (e) {
      if (e.target.id !== 'bs-text' || !ex.bs) return;
      ex.bs.draft = e.target.value;
      $('bs-cnt').textContent = Array.from(e.target.value).length + ' / ' + BS_MAX;
    });
    dialog.addEventListener('close', function () { dialog.remove(); });
    if (H.closeBattleEffect) H.closeBattleEffect();
    $('pg-explore').appendChild(dialog);
    dialog.showModal();
    bsocLoad(ex.bs);
  }
  function bsocFeedback(state, text) {
    var el = $('bsoc');
    if (!el || el.dataset.bskey !== state.key) return;
    el.parentElement.querySelector('.boss-guide-feedback').textContent = text;
  }
  function bsocLoad(state) {
    var req = {};
    state.request = req;
    function current() { return ex.bs === state && state.request === req && $('bsoc') && $('bsoc').dataset.bskey === state.key; }
    if (!bsOnline()) { var el0 = $('bsoc'); if (el0) el0.innerHTML = '<p class="hint">联网并登录后即可查看玩家攻略。</p>'; return; }
    if (state.data) bsocDraw();
    CLOUD.api('GET', '/api/boss?' + new URLSearchParams(state.params)).then(function (r) {
      if (!current()) return;
      if (r._code !== 200) { var e1 = $('bsoc'); if (e1) e1.innerHTML = '<p class="hint">' + esc(r.error || '读取失败') + '</p>'; return; }
      ex.bs.data = r;
      var mine = r.posts.filter(function (p) { return p.me; })[0];
      if (mine && !ex.bs.edit) { ex.bs.stars = mine.stars; }
      bsocDraw();
    }).catch(function () { if (current()) $('bsoc').innerHTML = '<p class="hint">连不上服务器</p>'; });
  }
  function starsTxt(n) { var h = ''; for (var i = 1; i <= 5; i++) h += '<i class="' + (i <= n ? 'on' : '') + '">★</i>'; return '<span class="bs-stars">' + h + '</span>'; }
  function bsAgo(t) { var s0 = (Date.now() - t) / 1000; if (s0 < 60) return '刚刚'; if (s0 < 3600) return Math.floor(s0 / 60) + ' 分钟前'; if (s0 < 86400) return Math.floor(s0 / 3600) + ' 小时前'; var dd = new Date(t); return (dd.getMonth() + 1) + '月' + dd.getDate() + '日'; }
  function bsocDraw() {
    var el = $('bsoc'), S = ex.bs, r = S && S.data; if (!el || !r || el.dataset.bskey !== S.key) return;
    var mine = r.posts.filter(function (p) { return p.me; })[0];
    var clears = r.clears.length ? r.clears.slice(0, 40).map(function (c) { return '<span class="bs-clr' + (c.me ? ' me' : '') + '" title="@' + esc(c.user) + '"><span class="pav' + (c.avatar ? ' img' : '') + '">' + avatarInner(c.avatar, c.name) + '</span>' + esc(c.name) + '</span>'; }).join('') + (r.clears.length > 40 ? '<span class="hint">等 ' + r.clears.length + ' 人</span>' : '')
      : '<p class="hint">还没有人通过' + S.diff + '难度。第一个通过的会是你吗？</p>';
    var form = '';
    if (r.canPost && (!mine || S.edit)) {
      var st = S.stars || 0, draft = S.draft == null ? (mine ? mine.text : '') : S.draft;
      form = '<div class="bs-form"><b>' + (mine ? '修改你的攻略' : '你已经通过了这个难度，写一份攻略吧') + '</b>' +
        '<div class="bs-pick" role="radiogroup" aria-label="评分">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" class="' + (n <= st ? 'on' : '') + '" data-bsstar="' + n + '" aria-label="' + n + ' 星">★</button>'; }).join('') + '<span class="hint">' + (st ? st + ' 星' : '给这个难度打个分（1~5 星）') + '</span></div>' +
        '<textarea id="bs-text" rows="4" maxlength="' + BS_MAX + '" placeholder="带了哪几只精灵、怎么打的、要注意什么……">\n' + esc(draft) + '</textarea>' +
        '<div class="bs-row"><span class="hint" id="bs-cnt">' + Array.from(draft).length + ' / ' + BS_MAX + '</span>' + (mine ? '<button type="button" class="btn ghost" data-bsx="1">取消</button>' : '') + '<button type="button" class="btn primary" data-bssend="1">' + (mine ? '保存修改' : '发表攻略') + '</button></div></div>';
    } else if (!r.canPost) form = '<p class="hint bs-lock">通过' + S.diff + '难度之后，可以在这里发攻略、给这个难度打分。</p>';
    var posts = r.posts.length ? r.posts.map(function (p) {
      var vb = function (v, ico, lab) { return '<button type="button" class="bs-v' + (p.my[v] ? ' on' : '') + '" data-bsvote="' + v + '" data-id="' + esc(p.id) + '"' + (p.me ? ' disabled title="不能给自己投票"' : ' title="' + lab + '"') + '>' + ico + ' <b>' + p[v] + '</b></button>'; };
      return '<li class="bs-post' + (p.me ? ' mine' : '') + '"><span class="pav' + (p.avatar ? ' img' : '') + '">' + avatarInner(p.avatar, p.name) + '</span><div class="bs-body">' +
        '<p class="bs-who"><b>' + esc(p.name) + '</b>' + starsTxt(p.stars) + '<span class="hint">' + bsAgo(p.edited || p.t) + (p.edited ? '（修改过）' : '') + '</span></p>' +
        '<p class="bs-text">' + esc(p.text) + '</p><p class="bs-acts">' + vb('up', '👍', '赞') + vb('down', '👎', '踩') + vb('fun', '😂', '欢乐') +
        (p.me ? '<button type="button" class="linkbtn" data-bsedit="1">修改</button><button type="button" class="linkbtn red" data-bsdel="' + esc(p.id) + '">删除</button>' : '') + '</p></div></li>';
    }).join('') : '<li class="hint bs-none">还没有攻略。</li>';
    el.innerHTML = '<div class="bs-top">' +
      (r.posts.length ? '<span class="bs-avg">' + starsTxt(Math.round(r.avg)) + ' <b>' + r.avg.toFixed(1) + '</b> <small>' + r.posts.length + ' 份评价</small></span>' : '<span class="hint">暂无评分</span>') + '</div>' +
      '<h4>已通过的玩家 <small>' + r.clears.length + ' 人</small></h4><div class="bs-clears">' + clears + '</div>' +
      '<h4>攻略 · 留言 <small>按赞数排序</small></h4>' + form + '<ul class="boss-guide-posts">' + posts + '</ul>';
  }
  function bsocClick(e) {
    var S = ex.bs, t; if (!S) return;
    if ((t = e.target.closest('[data-bsstar]'))) { var ta = $('bs-text'); if (ta) S.draft = ta.value; S.stars = +t.dataset.bsstar; bsocDraw(); return; }
    if (e.target.closest('[data-bsedit]')) { S.edit = true; S.draft = null; bsocFeedback(S, ''); bsocDraw(); var t2 = $('bs-text'); if (t2) t2.focus(); return; }
    if (e.target.closest('[data-bsx]')) { S.edit = false; S.draft = null; bsocFeedback(S, ''); bsocLoad(S); return; }
    if ((t = e.target.closest('[data-bssend]'))) {
      var text = ($('bs-text') || {}).value || '';
      if (!S.stars) { bsocFeedback(S, '先点星星给这个难度打个分（1~5 星）。'); return; }
      if (!text.trim()) { bsocFeedback(S, '攻略不能是空的。'); return; }
      t.disabled = true;
      CLOUD.api('POST', '/api/boss-post', Object.assign({ text:text, stars:S.stars }, S.params)).then(function (r) {
        if (r._code !== 200) { t.disabled = false; bsocFeedback(S, r.error || '发表失败'); return; }
        S.edit = false; S.draft = null;
        bsocFeedback(S, r.edited ? '攻略已修改。' : '攻略已发表。');
        if (ex.bs === S && $('bsoc')) bsocLoad(S);
      }).catch(function () { t.disabled = false; bsocFeedback(S, '连不上服务器'); });
      return;
    }
    if ((t = e.target.closest('[data-bsvote]'))) {
      if (t.disabled) return;
      CLOUD.api('POST', '/api/boss-vote', Object.assign({ id:t.dataset.id, v:t.dataset.bsvote }, S.params)).then(function (r) {
        if (r._code !== 200) { bsocFeedback(S, r.error || '操作失败'); return; }
        var P = S.data.posts.filter(function (p) { return p.id === t.dataset.id; })[0]; if (P) { P.up = r.up; P.down = r.down; P.fun = r.fun; P.my = r.my; }
        if (ex.bs === S) bsocDraw();
      }).catch(function () { bsocFeedback(S, '连不上服务器'); });
      return;
    }
    if ((t = e.target.closest('[data-bsdel]'))) {
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = '确认删除？'; return; }
      CLOUD.api('POST', '/api/boss-del', Object.assign({ id:t.dataset.bsdel }, S.params)).then(function (r) {
        if (r._code !== 200) { bsocFeedback(S, r.error || '删除失败'); return; }
        S.stars = 0;
        bsocFeedback(S, '攻略已删除。');
        if (ex.bs === S && $('bsoc')) bsocLoad(S);
      }).catch(function () { bsocFeedback(S, '连不上服务器'); });
    }
  }
  function dropName(D) { return D.items ? Object.keys(D.items).map(function (k) { return itemName(k) + (D.items[k] > 1 ? ' ×' + D.items[k] : ''); }).join('、') : D.energy ? '能量 ×' + fmt(D.energy) : '累积经验 ×' + fmt(D.exp); }
  // 每档难度第一次击败的奖励
  function firstReward(L, fk) {
    var R = L.reward, out = [];
    if (R.mon) {
      var m = newMon(R.mon.sid, R.mon.lv), T = acc.teams[acc.active], added = T.length < TEAM_SIZE;
      if (added) T.push(m.u);
      out.push('获得了 ' + form(m).name + '（LV' + R.mon.lv + '，' + m.nat + '）！' + (added ? '已加入' + tName(acc.active) + '。' : '已收入精灵仓库。'));
    }
    if (R.emblem) { if (!acc.emblems) acc.emblems = {}; acc.emblems[R.emblem] = 1; out.push('获得了「' + EMBLEMS[R.emblem].n + '」！以后你的' + SPMAP[R.emblem].name + '（包括还没进化的）都会带着它：' + EMBLEMS[R.emblem].d + '。'); }
    if (R.title && acc.titles.indexOf(R.title) < 0) { acc.titles.push(R.title); out.push('获得称号「' + titleName(R.title) + '」！点右上角的名字即可佩戴。'); }
    if (R.items || R.exp) earn('bossFirst', fk, { items: R.items, exp: R.exp });
    if (R.items) { out.push('获得 ' + Object.keys(R.items).map(function (k) { return itemName(k) + ' ×' + R.items[k]; }).join('、') + '，可以在精灵资料或「储存箱」里使用。'); }
    if (R.exp) { out.push('累积经验 +' + fmt(R.exp) + '，已放进经验背包。'); }
    if (R.bgm) { acc.mailSeen['barren-bgm'] = Date.now(); out.push('获得茶室音乐「' + bgmName(R.bgm) + '」！去陆羽茶室 · 我的房间就能换上，来拜访你茶室的船员也都能听到。'); }
    if (R.later) out.push('这一档难度的首次击败奖励将在之后添加，到时会通过邮箱补发给已经击败过的船员。');
    return out;
  }
  function weeklyReward(W) {
    var D = W.drops[Math.floor(Math.random() * W.drops.length)];
    var fix = Object.assign({}, W.item);
    if (W.cry) fix.m_mcry = (fix.m_mcry || 0) + W.cry[0] + Math.floor(Math.random() * (W.cry[1] - W.cry[0] + 1));
    var wi = Object.assign({}, fix); if (D.items) for (var wk in D.items) wi[wk] = (wi[wk] || 0) + D.items[wk];
    earn('weekly', '', { exp: W.exp + (D.exp || 0), energy: D.energy, items: wi });
    return ['日常挑战奖励：累积经验 +' + fmt(W.exp) + '、' + rwList({ items: fix }).join('、') + '；掉落了「' + dropName(D) + '」！'];
  }
  /* ---------- 服务器结算的单人对战（2026-10-25）：用服务器网址玩时，BOSS、挑战等由服务器开打和结算 ----------
   * 规则在 js/engine/pve.js 的 MODES。服务器改完存档后把整份存档发回来，这里直接换上（adoptAcc），再照服务器给的结果写提示。
   * 本地双击打开（没有服务器）时仍走原来的本机结算。 */
  function srvMode() { return !!(window.CLOUD && CLOUD.user()); }
  function patchAcc(fx) {   // 服务器改回的几项（cloud.js 上传后）：只换这几项
    if (!acc || !fx || typeof fx !== 'object') return;
    for (var k in fx) { if (fx[k] === null) delete acc[k]; else acc[k] = fx[k]; }
    save(); try { renderRes(); } catch (e) {}   // 不重画整页（剧情、对战画面开着时会被打断）
  }
  window.HS_CORE = function () { return (acc && acc.items && acc.items.g_core) || 0; };   // 对战里花圣晶石复活用（battle-ui.js 的 coreAsk）
  window.HS_ADOPT = function (js) { adoptAcc(js); renderRes(); };
  window.HS_USECORE = function () { if (!acc || !(acc.items.g_core > 0)) return false; acc.items.g_core--; save(); renderRes(); return true; };
  function adoptAcc(js) {
    try { var a = typeof js === 'string' ? JSON.parse(js) : js; if (!valid(a)) return false; acc = a; save(); return true; } catch (e) { return false; }
  }
  var pveBusy = false;
  function battlePending() { return pveBusy || !!(window.HSBATTLE && HSBATTLE.loading()); }
  // kind、args：服务器上的模式和参数；ui = { bg, back, pre() }；done(e, res)：e 是服务器的结算结果（作废时为 null）
  var pveChecked = false, pveResumeBusy = false;
  function pveResumeCheck() {
    if (pveChecked || pveResumeBusy || battlePending() || !ready() || !srvMode() || ex.fighting || !$('battle').hidden || document.querySelector('.soc-dlg')) return;
    pveResumeBusy = true;
    CLOUD.pve({ op: 'status' }).then(function (r) {
      pveResumeBusy = false;
      if (!r || !r.ok) return;
      pveChecked = true;
      if (!r.pending) return;
      var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'pve-resume';
      d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" aria-labelledby="pve-resume-title"><span class="tape l"></span><h2 id="pve-resume-title">还有一场未结束的战斗</h2><p>' + esc((r.opt && r.opt.foe) || 'PVE对战') + ' · 第' + (r.turn || 1) + '回合</p><p class="hint">体力、PP、状态与已用道具均已保存</p><p class="hint red" data-resume-error></p><div class="soc-foot"><button class="btn" data-pve-abandon>放弃战斗</button><button class="btn primary" data-pve-continue>继续战斗</button></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        var cont = e.target.closest('[data-pve-continue]'), abandon = e.target.closest('[data-pve-abandon]');
        if ((!cont && !abandon) || pveResumeBusy) return;
        pveResumeBusy = true;
        CLOUD.pve({ op: 'resume' }).then(function (saved) {
          if (!saved || !saved.ok) throw new Error(saved && saved.err || '暂时无法读取战斗');
          if (!saved.pending) { d.remove(); return; }
          if (abandon) return CLOUD.pve({ op: 'quit', seq: (saved.seq || 0) + 1 }).then(function (q) {
            if (!q || !q.ok) throw new Error(q && q.err || '暂时无法放弃战斗');
            if (q.end && q.end.acc) adoptAcc(q.end.acc); d.remove(); renderTop(); toast('已放弃保存的战斗');
          });
          var ui = saved.ui || {}, route = ui.route || {};
          Object.keys(route).forEach(function (k) { if (['view','planet','region','site','i','mode','area','boss','bossFrom','twPick','room'].indexOf(k) >= 0) ex[k] = route[k]; });
          ex.mode = route.mode || null; page = 'explore';
          if (ex.view === 'field') {
            var R = regionById(ex.region);
            if (R) {
              var F0 = fieldState(R.id), keys0 = R.bgs || [], inferred = keys0.findIndex(function (k) { return ui.bg && ui.bg.indexOf('/' + k + '.') >= 0 || ui.bg && ui.bg.indexOf('/' + k + '_') >= 0; });
              var alias = ex.region === 'hl_cabin' ? 1 : ex.region === 'hl_shop' ? 2 : -1;
              F0.scene = Math.max(0, Math.min(F0.scenes.length - 1, route.scene != null ? route.scene : alias >= 0 ? alias : inferred >= 0 ? inferred : 0));
              ex.region = R.id; ui.bg = F0.scenes[F0.scene].bg || ui.bg;
            }
          }
          if (ex.mode === 'intro') ex.host = $('pg-explore');
          d.remove();
          pveRemote(saved.kind, {}, ui, function (end, res) {
            ex.fighting = false; document.body.classList.remove('story-fight');
            if (end && end.keys) Object.keys(end.keys).forEach(function (k) { localStorage.setItem(k, end.keys[k]); });
            if (saved.kind === 'story' && ex.site && SCRIPT[ex.site]) {
              var F = FIGHTS[(end && end.rep && end.rep.key) || ''];
              if (res !== 'void' && (!F || !F.mustWin || res === 'win')) ex.i = (ex.i || 0) + 1;
              ex.view = 'vn'; ex.host = $('pg-explore'); $('pg-arena').hidden = true; $('pg-explore').hidden = false; renderVN(); syncBattle();
            } else {
              ex.mode = null; if (!ex.view || ex.view === 'vn') ex.view = 'planets';
              go('explore');
              if (saved.kind === 'highland') HSCHRISTMAS.highlandResult(end && end.rep);
              if (end && saved.kind !== 'highland') {
                var rep = end.rep || {}, rewards = end.rewards || {}, msg = xpMsg(rep.xp).concat(firstMsg(rep.fr));
                Object.keys(rewards.items || {}).forEach(function (k) { msg.push('获得' + itemName(k) + ' ×' + rewards.items[k] + '。'); });
                if (rewards.energy) msg.push('获得能量 ×' + fmt(rewards.energy) + '。');
                if (rewards.tokens) msg.push('获得竞技代币 ×' + rewards.tokens + '。');
                if (msg.length) toast(msg.join(''));
              }
            }
            save(); renderRes();
          }, saved);
        }).catch(function (err) { var box = d.querySelector('[data-resume-error]'); if (box) box.textContent = err.message || '网络不稳，请重试'; }).finally(function () { pveResumeBusy = false; });
      });
      d.querySelector('[data-pve-continue]').focus();
    }).catch(function () { pveResumeBusy = false; });
  }
  setInterval(pveResumeCheck, 1500);
  function pveRemote(kind, args, ui, done, resumeReply) {
    if (pveBusy) return; pveBusy = true;
    var L = LOADER.show(ui.loadText || '正在进入对战系统～', { delay:0 }); L.to(0.7);
    var presentation = {}, route = {};
    ['bg','back','where','corrupt','cuts','stars','env'].forEach(function (k) { if (ui[k] != null && typeof ui[k] !== 'function') presentation[k] = ui[k]; });
    ['view','planet','region','site','i','mode','area','boss','bossFrom','twPick','room'].forEach(function (k) { if (ex[k] != null) route[k] = ex[k]; });
    if (ex.view === 'field' && fields[ex.region]) route.scene = fields[ex.region].scene;
    presentation.route = route;
    (resumeReply ? Promise.resolve(resumeReply) : CLOUD.pve({ op: 'start', kind: kind, args: args, ui: presentation })).then(function (r) {
      if (!r || !r.ok) { pveBusy = false; L.close(); if (r && r.err) toast(r.err); if (ui.fail) ui.fail(r); if (r && r.pending) { pveChecked = false; pveResumeCheck(); } return; }
      if (r.acc) adoptAcc(r.acc);
      if (ui.adjust) ui.adjust(r, ui);
      var foe = r.opt || {};
      HSBATTLE.prepare(r.S, ui.bg, { loader:L, corrupt:ui.corrupt || ui.env === 'miasma', pre:r.pre, kind:kind, resume:r.resume, foe:foe.foe, diff:foe.diff }, function () {
        pveBusy = false; go(r);
      });
    }, function () { pveBusy = false; L.close(); });
    function go(r) {
      var o = r.opt || {}, endE = null;
      if (r.S.wild) { r.S.wild.where = ui.where || ''; r.S.wild.back = ui.back || ''; }
      stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
      if (ui.pre) ui.pre(); else $('pg-explore').hidden = true;
      $('pg-arena').hidden = false;
      window.HSBATTLE.start({ prepared:true, rewardPanel: kind !== 'highland', S: r.S, seq: r.seq || 0, resume: !!r.resume, remote: CLOUD.pve, foe: o.foe, diff: o.diff, bgm: o.bgm || null, bgmAt: o.bgmAt || null, back: ui.back || null, bg: ui.bg || null, corrupt: !!ui.corrupt, cuts: ui.cuts || null, stars: ui.stars || null, preEvs: r.pre || null, env: ui.env || null, wild: r.S.wild || null, onItem: useInv,
        onSrvEnd: function (e) { endE = e; if (e && e.acc) adoptAcc(e.acc); },
        onEnd: function (res, seen, downs, quit, endS) {
          var e = endE || (endS && endS.srvEnd) || null;
          if (e && !endE && e.acc) adoptAcc(e.acc);
          if (e && e.rewards && REW.collect) {
            var rep = e.rep || {}, first = rep.fr && rep.fr.mon, caught = rep.caught;
            REW.loot = e.rewards;
            REW.received = [first, caught].filter(Boolean).map(function (x) { return mon(x.u); }).filter(Boolean);
            REW.gains = (rep.xp && rep.xp.gains) || [];
          }
          done(e && !e.err ? e : null, res);
        } });
    }
  }
  // 服务器结算的战斗经验（ACC.battleXp 的结果）写成提示
  function xpMsg(x) {
    if (!x || !x.n) return [];
    var out = [];
    if (x.xp > 0) {
      out.push('击败了 ' + x.n + ' 只精灵，共获得 ' + fmt(x.xp) + ' 点经验' + (x.xp < x.raw ? '（今天的战斗经验已达上限 ' + fmt(PVE_XP_CAP) + '）' : '') + '：');
      if (REW.collect && !REW.loot) REW.gains = REW.gains.concat(x.gains || []);
      out.push((x.gains || []).map(gainMsg).join(''));
      out.push('经验背包 +' + fmt(x.pool) + '。');
    } else out.push('击败了 ' + x.n + ' 只精灵。今天通过战斗获得的经验已达上限（' + fmt(PVE_XP_CAP) + '），明天再来吧。');
    var got = (x.evGot || []).map(function (u) { var m = mon(u); return m ? form(m).name : ''; }).filter(Boolean);
    if (got.length) out.push(got.join('、') + (got.length > 1 ? ' 各' : ' ') + '获得 ' + x.ev + ' 点学习力。');
    return out;
  }
  // BOSS首次击败奖励（服务器已经发了）写成提示，和 firstReward 的一样
  function firstMsg(fr) {
    var out = []; if (!fr) return out;
    if (fr.mon) { var m = mon(fr.mon.u); if (m) out.push('获得了 ' + form(m).name + '（LV' + m.lv + '，' + m.nat + '）！' + (fr.mon.added ? '已加入' + tName(acc.active) + '。' : '已收入精灵仓库。')); }
    if (fr.emblem) out.push('获得了「' + EMBLEMS[fr.emblem].n + '」！以后你的' + SPMAP[fr.emblem].name + '（包括还没进化的）都会带着它：' + EMBLEMS[fr.emblem].d + '。');
    if (fr.title) out.push('获得称号「' + titleName(fr.title) + '」！点右上角的名字即可佩戴。');
    if (fr.items) out.push('获得 ' + Object.keys(fr.items).map(function (k) { return itemName(k) + ' ×' + fr.items[k]; }).join('、') + '，可以在精灵资料或「储存箱」里使用。');
    if (fr.exp) out.push('累积经验 +' + fmt(fr.exp) + '，已放进经验背包。');
    if (fr.bgm) out.push('获得茶室音乐「' + bgmName(fr.bgm) + '」！去陆羽茶室 · 我的房间就能换上，来拜访你茶室的船员也都能听到。');
    if (fr.later) out.push('这一档难度的首次击败奖励将在之后添加，到时会通过邮箱补发给已经击败过的船员。');
    return out;
  }
  // BOSS / 日常挑战结束后回到原来的界面
  function bossBack(view, set) {
    ex.fighting = false; document.body.classList.remove('story-fight');
    ex.view = view; set();
    $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
    renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
  }
  /* ---------- 自选出战面板（2026-10-27）：日常挑战、明明教官的试炼开打前，选好友的助战精灵、调整出战顺序（排第一的是首发） ----------
   * 自己的精灵来自当前配队，可以让某只休息；带助战时自己最多 4 只。选好后 go({ line: [精灵编号 或 'h'], helper: { user, u } 或 null, key: 助战的 key }) */
  function tpTeam() { return (acc.teams[acc.active] || []).map(mon).filter(Boolean).slice(0, TEAM_SIZE); }
  function tpHelpers() { return helperList().filter(function (h) { return h.key !== 'mm'; }); }
  function tpHelper() { return ex.tp && ex.tp.helper ? tpHelpers().filter(function (h) { return h.key === ex.tp.helper; })[0] || null : null; }
  function tpSync() {
    var team = tpTeam(), tk = acc.active + ':' + team.map(function (m) { return m.u; }).join(',');
    if (!ex.tp || ex.tp.tk !== tk) ex.tp = { tk: tk, helper: ex.tp ? ex.tp.helper : null, order: team.map(function (m) { return 'u' + m.u; }), off: {} };
    var T = ex.tp; team.forEach(function (m) { if (T.order.indexOf('u' + m.u) < 0) T.order.push('u' + m.u); });
    if (T.order.indexOf('h') < 0) T.order.push('h');
    var HP = tpHelper(), max = HP ? TEAM_SIZE - 1 : TEAM_SIZE, on = T.order.filter(function (k) { return k !== 'h' && !T.off[k] && team.some(function (m) { return 'u' + m.u === k; }); });
    while (on.length > max) T.off[on.pop()] = 1;   // 带上助战后超出 5 只：顺序最后的那只先休息
    return { team: team, HP: HP, max: max };
  }
  function tpLineup() {
    var X = tpSync(), T = ex.tp, out = [];
    T.order.forEach(function (k) {
      if (k === 'h') { if (X.HP) out.push({ k: 'h', h: X.HP }); return; }
      var m = X.team.filter(function (x) { return 'u' + x.u === k; })[0]; if (m && !T.off[k]) out.push({ k: k, m: m });
    });
    return out;
  }
  function tpArgs(args, tp) {
    if (!tp) return args;
    args.line = tp.line; args.helper = tp.helper;
    if (tp.helper && bsOnline()) CLOUD.api('POST', '/api/helper-use', { owner: tp.helper.user }).catch(function () {});   // 借了好友的助战：给主人记一次
    return args;
  }
  // 「再来一局」前检查：精灵都还在配队里、助战还借得到；返回出战列表（给预览用），不行就返回 null
  function tpValid(tp) {
    if (!tp || !Array.isArray(tp.line)) return null;
    var team = tpTeam(), out = [];
    for (var i = 0; i < tp.line.length; i++) {
      var v = tp.line[i];
      if (v === 'h') { var H = tpHelpers().filter(function (h) { return h.key === tp.key; })[0] || tp.hp; if (!H) return null; out.push({ h: H }); continue; }
      var m = team.filter(function (x) { return x.u === v; })[0]; if (!m) return null; out.push({ m: m });
    }
    return out.length ? out : null;
  }
  function openTeamPrep(title, go) {
    var old = $('tp-dlg'); if (old) old.remove();
    ex.tpGo = go; ex.tpTitle = title; loadHelpers(); renderTeamPrep();
  }
  function renderTeamPrep() {
    var d = $('tp-dlg'), active = document.activeElement, first = !d;
    var focusId = d && d.contains(active) ? active.id : '';
    if (!d) {
      d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'tp-dlg'; d.dataset.prepView = 'helpers';
      var scroll = {}, trigger = active;
      d.prepScroll = scroll;
      document.body.appendChild(d);
      function close() { d.remove(); if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true }); }
      d.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
        if (e.key !== 'Tab') return;
        var controls = [].filter.call(d.querySelectorAll('button'), function (b) { return !b.disabled && b.getClientRects().length; });
        var edge = e.shiftKey ? controls[0] : controls[controls.length - 1];
        if (document.activeElement === edge) { e.preventDefault(); controls[e.shiftKey ? controls.length - 1 : 0].focus(); }
      });
      d.addEventListener('click', function (e) {
        var t = e.target, T = ex.tp, b = t.closest('button');
        if (t === d || (b && b.hasAttribute('data-tpx'))) { close(); return; }
        if (!T || !b || b.disabled) return;
        if (b.dataset.tpview) {
          d.querySelectorAll('[data-prep-scroll]').forEach(function (el) { if (el.getClientRects().length) scroll[el.dataset.prepScroll] = el.scrollTop; });
          d.dataset.prepView = b.dataset.tpview;
          var pane = d.querySelector('[data-prep-scroll="' + b.dataset.tpview + '"]');
          pane.focus({ preventScroll: true });
          pane.scrollTop = scroll[b.dataset.tpview] || 0;
          return;
        }
        if (b.hasAttribute('data-tphelp')) { T.helper = b.dataset.tphelp || null; renderTeamPrep(); return; }
        if (b.dataset.tpoff) { if (tpLineup().filter(function (x) { return x.m; }).length > 1) T.off[b.dataset.tpoff] = 1; renderTeamPrep(); return; }
        if (b.dataset.tpon) { if (tpLineup().filter(function (x) { return x.m; }).length < tpSync().max) delete T.off[b.dataset.tpon]; renderTeamPrep(); return; }
        if (b.hasAttribute('data-tpgo')) {
          if (phonePrep() && d.dataset.prepView !== 'lineup') return;
          var L = tpLineup(); if (!L.some(function (x) { return x.m; })) return;
          var HP = tpHelper(), go = ex.tpGo;
          d.remove();
          if (go) go({ line: L.map(function (x) { return x.m ? x.m.u : 'h'; }), helper: HP ? { user: HP.user, u: +String(HP.key).split(':').pop() } : null, key: HP ? HP.key : null, hp: HP });
        }
      });
    }
    d.querySelectorAll('[data-prep-scroll]').forEach(function (el) { if (el.getClientRects().length) d.prepScroll[el.dataset.prepScroll] = el.scrollTop; });
    var helperFocus = d.contains(active) && active.hasAttribute('data-tphelp') ? active.dataset.tphelp : null;
    var X = tpSync(), T = ex.tp, L = tpLineup(), rest = X.team.filter(function (m) { return T.off['u' + m.u]; });
    var ownCount = L.filter(function (e) { return e.m; }).length;
    var card = function (e, i) {
      var m = e.m || e.h.mon, name = esc(form(m).name);
      return '<li class="prep-line-row' + (i ? '' : ' prep-lead') + '" data-k="' + e.k + '"><span class="prep-position">' + (i ? i + 1 : '首发') + '</span>' + prepMon(m, e.h ? '助战 · ' + e.h.owner : '') +
        (e.m ? '<button class="btn ghost prep-rest" type="button" id="prep-rest-' + e.k + '" data-tpoff="' + e.k + '" aria-label="让' + name + '休息"' + (ownCount > 1 ? '' : ' disabled title="至少带一只自己的精灵"') + '>休息</button>' : '') +
        '<span class="prep-grip" aria-hidden="true">⠿</span></li>';
    };
    d.innerHTML = '<section class="soc-box prep-box" role="dialog" aria-modal="true" aria-labelledby="prep-heading">' +
      '<header class="prep-head"><div><h2 id="prep-heading">战前准备</h2><p class="hint">' + esc(ex.tpTitle) + '</p></div><button type="button" class="btn ghost" id="prep-close" data-tpx>取消</button></header>' +
      '<div class="prep-body"><section class="prep-pane" id="prep-helpers" aria-labelledby="prep-helpers-title" tabindex="-1" data-prep-scroll="helpers"><h3 id="prep-helpers-title"><span class="prep-phone-step">第 1 步 · </span>助战精灵</h3><p class="hint prep-help-rule">可借用 1 只助战精灵，占用 1 个出战位置。</p>' +
      prepHelpers(tpHelpers(), X.HP, 'data-tphelp') + '</section><section class="prep-pane" id="prep-lineup" aria-labelledby="prep-lineup-title" tabindex="-1" data-prep-scroll="lineup"><h3 id="prep-lineup-title"><span class="prep-phone-step">第 2 步 · </span>出战顺序</h3>' +
      (L.length ? '<p class="hint prep-help-rule">按住精灵拖动调整顺序，第一位是首发。</p>' : '<p class="hint">当前配队没有可出战的精灵。</p>') + '<ol class="prep-line" id="tp-list">' + L.map(card).join('') + '</ol>' +
      (rest.length ? '<h4>休息中</h4><div class="prep-choices">' + rest.map(function (m) {
        return '<button type="button" class="prep-choice" data-tpon="u' + m.u + '" id="prep-return-u' + m.u + '"' + (ownCount >= X.max ? ' disabled' : '') + '>' + prepMon(m) + '<strong>' + (ownCount < X.max ? '上场' : '已满') + '</strong></button>';
      }).join('') + '</div>' : '') + '</section></div>' +
      '<footer class="prep-footer"><div class="prep-summary" role="status"><b>出战 ' + L.length + ' / ' + TEAM_SIZE + (X.HP ? ' · 含助战' : '') + '</b>' + (L.length ? '<small>首发 ' + esc(form(L[0].m || L[0].h.mon).name) + '</small>' : '') + '</div>' +
      '<div class="prep-actions"><button type="button" class="btn ghost prep-phone-action" data-tpview="helpers">上一步</button>' +
      '<button type="button" class="btn primary prep-phone-action" data-tpview="lineup"' + (ownCount ? '' : ' disabled') + '>下一步</button>' +
      '<button type="button" class="btn primary" id="prep-start" data-tpgo' + (ownCount ? '' : ' disabled') + '>开始战斗</button></div></footer></section>';
    var list = $('tp-list');
    if (window.HSUI && HSUI.sortable) HSUI.sortable(list, function (keys) { ex.tp.order = keys.concat(ex.tp.order.filter(function (k) { return keys.indexOf(k) < 0; })); renderTeamPrep(); });
    d.querySelectorAll('[data-prep-scroll]').forEach(function (el) { el.scrollTop = d.prepScroll[el.dataset.prepScroll] || 0; });
    var focus = focusId ? $(focusId) : helperFocus !== null && [].find.call(d.querySelectorAll('[data-tphelp]'), function (b) { return b.dataset.tphelp === helperFocus; });
    if (first || focusId || helperFocus !== null) (focus && !focus.disabled ? focus : $('prep-close')).focus({ preventScroll: true });
  }
  function startBossRemote(k, d, weekly, tp) {
    var B = BOSSES[k], WK = weekly ? WEEKLIES.filter(function (x) { return x.boss === k && x.d === d; })[0] : null; if (weekly && !WK) return;
    var L = B.lv[d]; if (!L || !(weekly ? wkOpen(WK) : levelOpen(k, d))) return;
    if (weekly && permits() < 1) { toast('挑战许可用完了。' + permitNext() + '。'); return; }
    if (weekly && !tp) { openTeamPrep('日常挑战 · ' + B.name, function (t) { startBossRemote(k, d, true, t); }); return; }   // 2026-10-27：先选助战和出战顺序
    pveRemote(weekly ? 'weekly' : 'boss', tpArgs({ k: k, d: d }, tp), { bg: BG[floraBg(B.bg)], back: weekly ? '日常挑战' : bossWhere(B) }, function (e, res) {
      var msg = [], first = false;
      if (e) {
        var r = e.rep;
        dailyHit('boss'); dailyHit('pve');
        if (r.res === 'win') {
          first = !!r.first;
          msg.push(weekly ? '日常挑战：击败了BOSS「' + B.name + '」！' : '击败了' + L.diff + '难度的BOSS「' + B.name + '」！');
          if (weekly) { msg.push('日常挑战奖励：累积经验 +' + fmt(r.wk.exp) + '、' + rwList({ items: r.wk.fix }).join('、') + '；掉落了「' + dropName(r.wk.drop) + '」！'); msg.push('消耗了 1 枚挑战许可。'); }
          else if (first) {
            msg = msg.concat(firstMsg(r.fr));
            if (B.lv[d + 1] && levelOpen(k, d + 1)) msg.push(B.lv[d + 1].diff + '难度已开放。');
            if (WEEKLIES.some(function (x) { return x.boss === k && x.d === d; })) msg.push('「' + B.name + '」' + L.diff + '难度的日常挑战已开放：从飞船终端进入，每次获胜消耗 1 枚挑战许可。');
            if (r.weeklyNew) msg.push('「日常挑战」已开放：从飞船终端进入，每次获胜消耗 1 枚挑战许可（已送你 1 枚）。');
          }
        }
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了，战绩和挑战许可都没有变化。');
      bossBack(weekly ? 'weekly' : 'boss', function () { ex.boss = k; ex.bossK = k; ex.bossD = first && !weekly && levelOpen(k, d + 1) ? d + 1 : d; });
      if (first && !weekly && k === 'tiger' && d === 0 && page === 'explore' && unlocked('tiger2') && !prog('tiger2').done) {
        msg.push('泰戈尔好像有话要说……');
        startVN('tiger2', 'replay', $('pg-explore'), true);
      }
      if (msg.length) toast(msg.join(''));
    });
  }
  function startBoss(k, d, weekly) {
    if (srvMode()) return startBossRemote(k, d, weekly);
    var B = BOSSES[k], WK = weekly ? WEEKLIES.filter(function (x) { return x.boss === k && x.d === d; })[0] : null; if (weekly && !WK) return;
    var L = B.lv[d]; if (!L || !(weekly ? wkOpen(WK) : levelOpen(k, d))) return;
    if (weekly && permits() < 1) { toast('挑战许可用完了。' + permitNext() + '。'); return; }   // 2026-10-18：只有打赢才消耗挑战许可
    seedSeenFx();
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
    if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var p = team.map(storyMon);
    var bossFx = L.boss ? JSON.parse(JSON.stringify(L.boss)) : null;
    if (bossFx && bossFx.past && acc.seenFx && acc.seenFx.past) bossFx.pastKnown = 1;   // 「东北的往事」第一次发动之前不显示
    if (bossFx && bossFx.rebirth && acc.seenFx && acc.seenFx.rebirth) bossFx.rebirthKnown = 1;   // 「枯萎中蜕生」第一次发动之前不显示
    var a = L.team ? L.team.map(function (T) {   // 多只BOSS（奥多亚克困难）：形态切换技能不放进技能表
      return { id: B.sid, lv: L.lv, moves: T.moves || defaultMoves(B.sid, L.lv).filter(function (n) { return n !== '歼灭形态' && n !== '护阵形态'; }), nick: T.nick, img: SPRITES[B.sid], maxhp: T.maxhp, odoForm: T.odoForm, boss: JSON.parse(JSON.stringify(T.boss)) };
    }) : [{ id: B.sid, lv: L.lv, moves: defaultMoves(B.sid, L.lv), nick: B.name, img: SPRITES[B.sid], maxhp: L.hp, onlyHit: L.only, boss: bossFx }];
    seeMon(B.sid, L.lv);
    var rec = bossRec(k, weekly ? wkKey(WK) : d); rec.tries++; save();
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: weekly ? 'weekly' : 'boss', p: p, a: a, foe: 'BOSS', diff: weekly ? '日常挑战' : L.diff + '难度', bgm: L.bgm, bgmAt: L.bgmAt, items: invCopy(), onItem: useInv, bg: BG[floraBg(B.bg)], back: weekly ? '日常挑战' : bossWhere(B),
      onEnd: function (res, seen, downs) {
        var msg = [], first = false, wasWeekly = weeklyOpen();
        dailyHit('boss'); dailyHit('pve');
        if (res === 'win') {
          first = !rec.wins; rec.wins++;
          msg.push(weekly ? '日常挑战：击败了BOSS「' + B.name + '」！' : '击败了' + L.diff + '难度的BOSS「' + B.name + '」！');
          if (weekly) { permits(); acc.permit.n = Math.max(0, acc.permit.n - 1); msg = msg.concat(weeklyReward(WK)); msg.push('消耗了 1 枚挑战许可。'); }
          else if (first) {
            msg = msg.concat(firstReward(L, k + ':' + d));
            if (B.lv[d + 1] && levelOpen(k, d + 1)) msg.push(B.lv[d + 1].diff + '难度已开放。');
            if (WEEKLIES.some(function (x) { return x.boss === k && x.d === d; })) msg.push('「' + B.name + '」' + L.diff + '难度的日常挑战已开放：从飞船终端进入，每次获胜消耗 1 枚挑战许可。');
            if (!wasWeekly && weeklyOpen()) msg.push('「日常挑战」已开放：从飞船终端进入，每次获胜消耗 1 枚挑战许可（已送你 1 枚）。');
          }
        }
        msg = msg.concat(battleRewards(team, seen, downs));
        if (weeklyOpen()) permits();
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = weekly ? 'weekly' : 'boss'; ex.boss = k; ex.bossK = k; ex.bossD = first && !weekly && levelOpen(k, d + 1) ? d + 1 : d;   // 第一次打赢后自动切到下一档
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        // 第一次打赢简单难度的泰戈尔：它有话要说（小剧情，介绍普通难度）
        if (first && !weekly && k === 'tiger' && d === 0 && page === 'explore' && unlocked('tiger2') && !prog('tiger2').done) {
          msg.push('泰戈尔好像有话要说……');
          startVN('tiger2', 'replay', $('pg-explore'), true);
        }
        if (msg.length) toast(msg.join(''));
      } });
  }

  function weeklyCardsHTML() {
    var html = '', seen = {};
    WEEKLIES.forEach(function (W) {
      if (seen[W.boss]) return; seen[W.boss] = 1;
      var op = WEEKLIES.map(function (x, i) { return [x, i]; }).filter(function (p) { return p[0].boss === W.boss && wkOpen(p[0]); });
      if (!op.length) return;
      var WB = BOSSES[W.boss], pick = op[op.length - 1];
      html += challengeEntry('data-weekly="' + (pick[1] + 1) + '"', WB.name, bossWhere(WB), [WB.sid]);
    });
    return html + ewkCardHTML();
  }
  function renderWkHub() {
    $('pg-explore').innerHTML = '<section class="challenge-page"><div class="crumb"><button type="button" class="btn ghost" id="wkhub-back">‹ 返回飞船终端</button><b>日常挑战</b>' + dailyPermitHTML(permits()) +
      '</div><div class="challenge-scroll"><div class="challenge-grid">' + weeklyCardsHTML() + '</div></div></section>';
  }
  function renderEwk() {
    var T = ewkType(ex.ewkT), sid = ewkSid(T.t), S = SPMAP[sid], d = ex.ewkD | 0, L = EWK.lv[d], pn = permits(), DR = PVE.ewkDrop(T, L), nm0 = ewkName(T, sid), lb = ewkLabel(T);
    var rec = (acc.bosses && acc.bosses[recKey('ewk_' + T.t, d)]) || {};
    var tabs = '<div class="fparts boss-tabs" role="tablist">' + EWK.lv.map(function (x, i) { return '<button type="button" role="tab" class="tab' + (i === d ? ' on' : '') + '" aria-selected="' + (i === d) + '" data-ewkd="' + i + '">' + x.diff + (bossWon('ewk_' + T.t, i) ? ' ✓' : '') + '</button>'; }).join('') + '</div>';
    var bg = ewkBg(sid);
    var art = (bg ? '<img src="' + bg + '" alt="" class="boss-bg">' : '') +
      (T.team ? '<span class="ewk-trio">' + T.team.map(function (x) {
        return '<img src="' + SPRITES[x] + '" alt="' + esc(SPMAP[x].name) + '">';
      }).join('') + '</span>' : '<img src="' + SPRITES[sid] + '" alt="' + esc(S.name) + '" class="boss-mon">');
    renderChallengeDetail({
      back: '<button type="button" class="btn ghost" id="ewk-back">‹ 返回日常挑战</button>',
      title: '日常挑战 · ' + (T.team ? lb : (T.label || T.t + '系') + ' · ' + S.name),
      name: nm0, permits: pn, tabs: tabs, art: art, d: d, badge: lb + ' · ' + L.diff + '难度',
      description: T.team ? '三只轮流上场，打倒一只换下一只。' :
        (T.developed ? '每周从飞船研发的机械系精灵中随机选择一只，还剩 ' : '本周的' + T.t + '系BOSS，还剩 ') + ewkLeft() + ' 换下一只。',
      effects: fxRules(L), lv: L.lv, hp: T.team ? '每只开战时确定（共 ' + T.team.length + ' 只）' : '开战时确定', rec: rec,
      reward: '每次击败获得' + itemName(T.item) + ' ×' + DR[0] + '–' + DR[1] + '、累积经验 ×' + fmt(L.exp) + '，另有经验和学习力',
      hint: (srvMode() ? '开打前可以选择好友的助战精灵和出战顺序（精灵来自' + tName(acc.active) + '）。' :
        '会使用你当前的出战配队（' + tName(acc.active) + '）。') + '对战中可以使用补药。',
      button: '<button type="button" class="btn primary" data-ewkgo="1"' + (pn > 0 ? '' : ' disabled') + '>开始挑战</button>'
    });
  }
  function startEwkRemote(t, d, tp) {
    var T = ewkType(t), sid = T && ewkSid(t), L = EWK.lv[d]; if (!sid || !L || !weeklyOpen()) return;
    if (permits() < 1) { toast('挑战许可用完了。' + permitNext() + '。'); return; }
    if (!tp) { openTeamPrep('日常挑战 · ' + (T.label ? T.label + ' · ' + SPMAP[sid].name : T.team ? '地球挑战' : t + '系 · ' + SPMAP[sid].name), function (x) { startEwkRemote(t, d, x); }); return; }   // 2026-10-27：先选助战和出战顺序
    pveRemote('ewk', tpArgs({ t: t, d: d }, tp), { bg: ewkBg(sid), back: '日常挑战' }, function (e, res) {
      var msg = [];
      if (e) {
        var r = e.rep, S = SPMAP[r.sid];
        dailyHit('boss'); dailyHit('pve');
        if (r.res === 'win') msg.push(ewkLabel(T) + '：击败了' + L.diff + '难度的「' + ewkName(T, r.sid) + '」！获得' + itemName(r.drop.item) + ' ×' + r.drop.n + '、累积经验 +' + fmt(r.drop.exp) + '。消耗了 1 枚挑战许可。');
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了，战绩和挑战许可都没有变化。');
      bossBack('ewk', function () { ex.ewkT = t; ex.ewkD = d; });
      if (msg.length) toast(msg.join(''));
    });
  }
  function startEwk(t, d) {
    if (srvMode()) return startEwkRemote(t, d);
    var T = ewkType(t), sid = T && ewkSid(t), L = EWK.lv[d]; if (!sid || !L || !weeklyOpen()) return;
    if (permits() < 1) { toast('挑战许可用完了。' + permitNext() + '。'); return; }
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var a = PVE.ewkFoes(T, L, Date.now(), Math.random);
    a.forEach(function (f) { seeMon(f.id, L.lv); });
    var rec = bossRec('ewk_' + t, d); rec.tries++; save();
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: 'ewk', p: team.map(storyMon), a: a, foe: 'BOSS', diff: ewkLabel(T) + ' · ' + L.diff, bgm: L.bgm, ordered: !!T.team, items: invCopy(), onItem: useInv, bg: ewkBg(sid), back: '日常挑战',
      onEnd: function (res, seen, downs) {
        var msg = [];
        dailyHit('boss'); dailyHit('pve');
        if (res === 'win') {
          rec.wins++; permits(); acc.permit.n = Math.max(0, acc.permit.n - 1);
          var DR = PVE.ewkDrop(T, L), n = DR[0] + Math.floor(Math.random() * (DR[1] - DR[0] + 1)), it = {}; it[T.item] = n;
          earn('ewk', '', { items: it, exp: L.exp });
          msg.push(ewkLabel(T) + '：击败了' + L.diff + '难度的「' + ewkName(T, sid) + '」！获得' + itemName(T.item) + ' ×' + n + '、累积经验 +' + fmt(L.exp) + '。消耗了 1 枚挑战许可。');
        }
        msg = msg.concat(battleRewards(team, seen, downs));
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = 'ewk'; ex.ewkT = t; ex.ewkD = d;
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg.length) toast(msg.join(''));
      } });
  }
  /* ---------- 剧情回顾（2026-10-20）：星际探索第一排的入口，集中重温剧情 ----------
   * 主线（按章节卡片进入）、支线（含世界任务）、画廊（所有 CG）、音乐鉴赏（只列出听过的曲子）、角色立绘（只显示见过的角色，资料按剧情进度揭示） */
  var ARC_TABS = [['main', '主线任务'], ['side', '支线任务'], ['world', '世界任务'], ['event', '活动任务'], ['cg', '画廊'], ['music', '音乐鉴赏'], ['chars', '角色立绘']];
  // 2026-11-03：曲名统一从 audio.js 的 NAMES 取（HSTRACK），这里只写在哪里播放
  var MUSIC = [
    ['ui', '主界面'], ['uiOld', '主界面（旧版）'], ['christmasDay', '圣诞活动 · 主界面'], ['christmasEve', '海伦娜星 · 圣诞场景'], ['base', '基地'], ['garden', '太空种植园'], ['summon', '荆楚号 · 召唤'], ['arena', '竞技对战'], ['earth', '地球的剧情'],
    ['scotlandTheBrave', '地球 · 爱丁堡'], ['cityOfRome', '地球 · 罗马'], ['sanctify', '地球 · 梵蒂冈 · 审判庭'],
    ['glory1', '爱丁堡 · 牛尉之家'], ['glory2', '爱丁堡 · 牛尉之家'], ['glory3', '爱丁堡 · 牛尉之家'],
    ['hotpotBeijing', '香巴辣火锅 · 开场'], ['hotpotKing', '香巴辣火锅 · 最后 30 秒'],
    ['faceEnemy', '剧情对战开场'], ['normal', '野外与剧情对战'], ['stage', '星球挑战'], ['pvp', '竞技对战与切磋'],
    ['boss', '简单难度BOSS战'], ['boss2', '普通难度BOSS战'], ['boss3', '困难难度BOSS战与日常挑战'], ['tigerFinal', '？'],
    ['flora', '芙罗拉星'], ['floraGrass', '芙罗拉星 · 草甸'], ['floraForest', '芙罗拉星 · 丛林'], ['floraFallen', '瘴气化之后的芙罗拉星'], ['floraLab', '盐碱地 · 地下实验室'],
    ['grassTalk', '剧情'], ['memory', '剧情'], ['saver', '剧情'], ['disCommunication', '瘴气化之后的野外对战'], ['beforeEnd', '？'],
    ['spa', '温泉疗养'], ['kb', '坎伯兰星'], ['kbSurface', '坎伯兰星 · 水面'], ['kbShallow', '坎伯兰星 · 浅海'], ['kbDeep', '坎伯兰星 · 深海'], ['kbDeep2', '坎伯兰星保卫战'], ['kbDeep3', '星云显现之后的坎伯兰星'],
    ['temple', '坎伯兰星 · 古代神殿'], ['vitalVoyage', '？'], ['finalStar', '剧情'], ['decision', '剧情'], ['ngc2237', '玫瑰星云'],
    ['pompeii', '庞贝星'], ['pompeiiField', '庞贝星 · 熔岩原'], ['pompeiiCity', '庞贝星 · 饮火城'], ['warriorsCity', '庞贝星 · 标题画面'], ['mingTheme', '明明教官的试炼 · 无尽作战'], ['mingBattle1', '明明教官的试炼 · 关卡'], ['mingBattle2', '明明教官的试炼 · 高难 / 最终试炼'], ['mingFinal1', '明明教官的试炼 · 通常 · 第三只精灵'], ['mingFinal2', '明明教官的试炼 · 高难 / 最终试炼 · 第三只精灵']
  ].map(function (m) { return [m[0], window.HSTRACK ? HSTRACK(m[0]) : m[0], m[1]]; });
  var MUSIC_ALIAS = { disComScene: 'disCommunication', faceEnemyScene: 'faceEnemy' };
  window.HSHEARD = function (k) {
    if (!acc || !k || k === 'silence') return; k = MUSIC_ALIAS[k] || k;
    if (!acc.heard) acc.heard = {}; if (acc.heard[k]) return; acc.heard[k] = Date.now(); save();
  };
  function heard(k) {
    if (k === 'ui' || (acc.heard && acc.heard[k])) return true;
    // 这个功能上线之前就听过的：剧本里写了这首曲子、而且已经读完的剧情也算
    for (var id in SCRIPT) if (prog(id).done && SCRIPT[id].some(function (st) { return st.bgm && (MUSIC_ALIAS[st.bgm] || st.bgm) === k; })) return true;
    return false;
  }
  // 角色：k 是剧本里的说话人；facts = [[读完哪段剧情后揭示, 文字]]
  var ARC_CHARS = [
    { k: 'p', facts: [['', '省实验中学的学生，月考全年级第一，被选入了星际探索计划。']] },
    { k: 'v', facts: [['school', '你的朋友，月考全年级第二，和你一起被选入星际探索计划。挑选伙伴精灵时，她选了克制你的那一只。'], ['flora2', '随身带着 Dr.黄 交给小队的精灵翻译器。'], ['flora3', '为了接住空投下来的烟雾保护头盔，用头去接，被砸晕了（头盔完好无损）。'], ['spa', '发现荆楚号的咸宁居然藏着一片温泉疗养区。']] },
    { k: 'z', facts: [['school', '班主任兼物理老师，带你们参加星际探索计划。口头禅是「李比鱼」（你比如）和「摸擦力」（摩擦力），叮嘱里总要讲两句物理。'], ['board', '一路把你们送到酒泉，在发射塔前道别，留在了地球。']] },
    { k: 't', facts: [['jiuquan', '为了寻找点点，独自从格拉斯哥偷渡到了酒泉卫星发射中心。给了你 1000 能量当封口费。'], ['board', '藏在物资箱里混上了火箭，入轨后才钻出来。'], ['plant', '在地球上最爱种菜，阳台和楼顶都种满了，小区里的叔叔阿姨叫她「叶伯伯」。'], ['flora4', '追着点点的气味独自闯进丛林，被瘴气玛西抓走，关在叶之村落，后来被救了出来。'], ['flora6', '一时冲动踏上了盐碱地。']] },
    { k: 'y', facts: [['jiuquan', 'Threego 一直在找的人，会叫她「姐姐」。半年前登上飞船之后，就和大家失去了联系。'], ['flora5', '说过自己「不会死，会活着等姐姐找到他」。']] },
    { k: 'b', facts: [['board', '省实验的学生，比你们早一批登上荆楚号，在鄂州港迎接新船员。自称「神」，说到得意处眼镜会发光。'], ['academy', '在学院部管着记录所有精灵的「黄冈秘鉴」。'], ['flora3', '派无人机给地面小队空投了烟雾保护头盔。'], ['flora5', '交给 Vanber 一颗炸弹，结果「困了睡觉就忘了」说。']] },
    { k: 'h', facts: [['xiaogan', '省实验的学生，常驻孝感大厅，介绍模拟对战系统。'], ['flora2', '把精灵翻译器交给了地面小队，只说「以前在别的地方用过差不多的」。'], ['brawl', '说自己以前在很远很远的地方玩过差不多的东西，打了很久很久……被追问时慌忙岔开了话题。']] },
    { k: 'ai', facts: [['board', '荆楚号的舰内系统语音。']] },
    { k: 'mm', facts: [['mingming', '古城防卫部的教官，给队员们配备机械精灵董之盾。'], ['fl_chal2', '按防卫部「出任务可以向队友借精灵」的老规矩，把自己的 LV30 赫菲斯借给你助战。']] },
    { k: 'tg', facts: [['tiger', '从东北招募的特殊虎系精灵，常驻古城防卫部，辅助船员们训练。'], ['tiger2', '在东北受过语言训练，一开口就是东北话。']] },
    { k: 'kr', facts: [['flora2', '芙罗拉星草甸上的原住民。被瘴气污染时袭击过小队，瘴气散去后带你们逃到了草甸。戴上翻译器就能听懂它说话。'], ['flora5', '说盐碱地几千年来一直静静地在那里，一次小地震之后才开始冒瘴气。']] },
    { k: 'kl', facts: [['flora3', '在丛林里专门猎杀瘴气精灵的「猎杀者」，不回应翻译器。'], ['flora5', '原本是住在林子最深处的森林守护者。'], ['flora6', '猎杀瘴气精灵的卡莱，是被辰爷用瘴气驯化的。']] },
    { k: 'ms', facts: [['flora4', '丛林里被瘴气玛西围攻的小玛西，戴着翻译器能听懂它说话。']] },
    { k: 'lc', facts: [['travelcat', '芙罗拉星上很少见的叶子喵一族。族里要求隐居，她却向往远方，在星球之间旅行。'], ['flora4', '每回来一次，就发现家里的瘴气浓了一点。一族的村子叫「叶之村落」。'], ['flora6', '叶子喵一族生来带着一点净化的光；她在外面走了很远、打了很多场，光已经强到能把瘴气挡在外面。']] },
    { k: 'cy', facts: [['flora5', '代号「常春藤怀克」，常春藤组织的特工。戴眼镜，高雅而高傲，自称「一鸟大人派我来驱赶这颗星球上的一切生灵」。'], ['flora6', '用瘴气驯化了一大批卡莱。']] },
    { k: 'r', facts: [['core', '荆楚号 · 宜昌三峡能源核心的主人。']] }
  ];
  function arcSeen(k) {
    if (k === 'p') return true;
    for (var id in SCRIPT) if (prog(id).done && SCRIPT[id].some(function (st) { return st.s === k; })) return true;
    return false;
  }
  function arcFirst(k) { for (var id in SITES) if (SCRIPT[id] && SCRIPT[id].some(function (st) { return st.s === k; })) return id; return null; }
  function arcImgs(k) {   // [默认, 差分...]；精灵角色用精灵立绘
    var C = CAST[k]; if (!C) return [];
    var base = k === 'p' ? playerArt() : C.img;
    if (base) return [CHARS[base]].concat(Object.keys(CHARS).filter(function (x) { return x.indexOf(base + '_') === 0; }).map(function (x) { return CHARS[x]; })).filter(Boolean);
    if (C.spr) return [form({ sid: C.spr, lv: C.sprLv || 1 }).img];
    return [];
  }
  function arcRow(id, kind) {
    var S = SITES[id], pr = prog(id), done = pr.done, open = unlocked(id);
    if (!done && !open) return '<li class="arc-it locked"><span class="arc-no">？</span><div><b>？？？</b><small>' + (kind === 'side' ? '尚未开放' : '继续推进剧情后解锁') + '</small></div></li>';
    var P = planetOf(S.planet);
    return '<li class="arc-it' + (done ? '' : ' unread') + '"><img src="' + BG[S.bg] + '" alt="" class="arc-th"><div><span class="sc-tag">' + esc(S.chapter) + '</span><b>' + esc(S.name) + '</b><small>' + esc(P ? P.name : '') + (done ? '' : ' · 还没读') + '</small>' + (done ? '<p class="hint">' + esc(S.d) + '</p>' : '') + '</div>' +
      (done ? '<button type="button" class="btn" data-arcplay="' + id + '">重温</button>' : '<button type="button" class="btn ghost" data-arcgo="' + id + '">去阅读</button>') + '</li>';
  }
  function arcChapter(id) { return CHAPTERS.filter(function (C) { return C.id === id; })[0] || null; }
  function arcChapterOpen(C) { return C && C.sites.some(function (id) { return prog(id).done || unlocked(id); }); }
  function arcMain() {
    var cards = CHAPTERS.map(function (C) {
      var parts = C.n.split(' · '), count = C.sites.filter(function (id) { return prog(id).done; }).length, open = arcChapterOpen(C);
      var art = C.id === 'ch1' ? CARDS.flora.img : C.id === 'ch2' ? CARDS.kb.img : C.id === 'ch3' ? CARDS.pompeii.img : BG[SITES.school.bg];
      return '<button type="button" class="arc-chapter-card' + (open ? '' : ' locked') + '" data-arcchapter="' + esc(C.id) + '"' + (open ? '' : ' disabled') + '><img src="' + art + '" alt=""><div><small>' + esc(parts[0]) + '</small><h3>' + esc(parts.slice(1).join(' · ') || '从地球出发') + '</h3><p>' + esc(C.d) + '</p><span>' + (open ? '已读 ' + count + ' / ' + C.sites.length + ' 段' + (C.wip ? ' · 未完待续' : '') : '继续推进主线后开放') + '</span></div><b aria-hidden="true">›</b></button>';
    }).join('');
    var icons = { side: '📜', world: '🌍', event: '🎄', cg: '🖼️', music: '🎵', chars: '👥' };
    var extras = ARC_TABS.filter(function (t) { return t[0] !== 'main'; }).map(function (t) { return '<button type="button" class="arc-category-card" data-arctab="' + t[0] + '"><span aria-hidden="true">' + icons[t[0]] + '</span><b>' + esc(t[1]) + '</b><i aria-hidden="true">›</i></button>'; }).join('');
    return '<div class="arc-chapter-grid" aria-label="主线章节">' + cards + '</div><h3 class="arc-other-title">其他回顾</h3><div class="arc-category-grid">' + extras + '</div>';
  }
  function arcChapterBody(C) {
    var hidden = false, rows = [];
    C.sites.forEach(function (id) { var row = arcRow(id, 'main'); if (row.indexOf('arc-it locked') >= 0) { if (hidden) return; hidden = true; } rows.push(row); });
    return '<section class="arc-sec"><header class="arc-chapter-heading"><h2>' + esc(C.n) + '</h2><p>' + esc(C.d) + '</p><small>选择一段剧情重温，不会重复发放奖励。' + (C.wip ? ' 本章未完待续。' : '') + '</small></header><ol class="arc-list">' + rows.join('') + '</ol></section>';
  }
  function arcSide(kind) {   // 2026-10-24：支线 / 世界任务 / 活动任务分成三个并列的分页
    var ids = Object.keys(SITES).filter(function (id) {
      if (id === 'helenaArrival') return kind === 'event';
      var S = SITES[id]; if (!S.side) return false;
      var k = S.event ? 'event' : S.chapter.indexOf('世界任务') === 0 ? 'world' : 'side';
      return k === kind;
    });
    var vis = ids.filter(function (id) { return prog(id).done || unlocked(id); });
    var n = ids.filter(function (id) { return prog(id).done; }).length, nm = kind === 'event' ? '活动任务' : kind === 'world' ? '世界任务' : '支线';
    return '<p class="hint">已读完 ' + n + ' / ' + ids.length + ' 段' + nm + '。还没开放的不会显示。</p>' +
      '<section class="arc-sec"><ol class="arc-list">' + (vis.map(function (id) { return arcRow(id, 'side'); }).join('') || '<li class="hint">还没有开放的' + nm + '。</li>') + '</ol></section>';
  }
  function arcMusic() {
    var n = MUSIC.filter(function (m) { return heard(m[0]); }).length;
    return '<p class="hint">听过的曲子会出现在这里（' + n + ' / ' + MUSIC.length + '）。试听时背景音乐会暂停。</p><ol class="arc-music">' + MUSIC.map(function (m, i) {
      var ok = heard(m[0]), on = ex.arcPlay === m[0];
      return ok ? '<li class="' + (on ? 'on' : '') + '"><span class="arc-no">' + (i + 1) + '</span><div><b>' + esc(m[1]) + '</b><small>' + esc(m[2]) + '</small></div><button type="button" class="btn' + (on ? ' primary' : '') + '" data-arcmus="' + m[0] + '">' + (on ? '■ 停止' : '▶ 试听') + '</button></li>'
        : '<li class="locked"><span class="arc-no">' + (i + 1) + '</span><div><b>？？？</b><small>还没听过</small></div></li>';
    }).join('') + '</ol>';
  }
  function arcChars() {
    var L = ARC_CHARS.filter(function (c) { return CAST[c.k] && arcSeen(c.k); });
    var met = acc.cumberDay != null;
    var cards = L.map(function (c) {
      var C = CAST[c.k], imgs = arcImgs(c.k), f1 = (c.facts[0] && c.facts[0][0]) || arcFirst(c.k), known = c.facts.filter(function (f) { return !f[0] || prog(f[0]).done; }), more = known.length < c.facts.length;
      var sel = (ex.arcFace && ex.arcFace[c.k]) | 0; if (sel >= imgs.length) sel = 0;
      return '<article class="arc-ch"><span class="tape r"></span><div class="arc-face' + (C.img || c.k === 'p' ? '' : ' arc-mon') + '">' + (imgs.length ? '<img src="' + imgs[sel] + '" alt="' + esc(C.name()) + '">' : '<span class="arc-ini" style="background:' + C.color + '">' + esc(C.name().slice(0, 1)) + '</span>') + '</div>' +
        '<div class="arc-cht"><h3 style="color:' + C.color + '">' + esc(C.name()) + '</h3>' + (f1 && c.k !== 'p' ? '<small class="hint">首次登场：' + esc(SITES[f1].chapter) + '</small>' : '') +
        '<ul>' + known.map(function (f) { return '<li>' + esc(fill(f[1])) + '</li>'; }).join('') + (more ? '<li class="hint">？？？（继续推进剧情，会知道更多）</li>' : '') + '</ul>' +
        (imgs.length > 1 ? '<div class="arc-vars">' + imgs.map(function (u, i) { return '<button type="button" class="' + (i === sel ? 'on' : '') + '" data-arcface="' + c.k + '|' + i + '" aria-label="差分 ' + (i + 1) + '"><img src="' + u + '" alt=""></button>'; }).join('') + '</div>' : '') + '</div></article>';
    });
    if (met) cards.push('<article class="arc-ch"><span class="tape r"></span><div class="arc-face"><img src="' + CHARS.cumber + '" alt="？？？"></div><div class="arc-cht"><h3>？？？</h3><small class="hint">在坎伯兰星 · 深渊潜底遇到</small><ul><li>在深海里遇到的神秘女子，问你：「……你怎么在这里？」</li><li class="hint">？？？</li></ul></div></article>');
    return '<p class="hint">已经遇见 ' + cards.length + ' 位角色。资料会随着剧情推进逐渐揭示。</p><div class="arc-chars">' + cards.join('') + '</div>';
  }
  var arcAudio = null;
  function arcStop() { if (arcAudio) { arcAudio.pause(); arcAudio = null; } if (ex.arcPlay) { ex.arcPlay = null; if (window.HSAUDIO && HSAUDIO.hold) HSAUDIO.hold(false); } }
  function arcMus(k) {
    if (ex.arcPlay === k) { arcStop(); renderArchive(); return; }
    arcStop(); var src = window.HSAUDIO && HSAUDIO.src && HSAUDIO.src(k === 'ui' ? 'uiNew' : k); if (!src) return;
    if (HSAUDIO.hold) HSAUDIO.hold(true);
    arcAudio = new Audio(src); arcAudio.loop = true; arcAudio.volume = Math.max(0.05, HSAUDIO.vol ? HSAUDIO.vol() : 0.6); var pp = arcAudio.play(); if (pp) pp.catch(function () {});
    ex.arcPlay = k; renderArchive();
  }
  function renderArchive() {
    var tab = ex.arcTab || 'main', chapter = tab === 'main' && arcChapter(ex.arcChapter), inside = tab !== 'main' || !!chapter;
    var content = tab === 'side' ? arcSide('side') : tab === 'world' ? arcSide('world') : tab === 'event' ? arcSide('event') : tab === 'cg' ? cgGallery(Object.keys(SITES)) : tab === 'music' ? arcMusic() : tab === 'chars' ? arcChars() : chapter ? arcChapterBody(chapter) : arcMain();
    var name = chapter ? chapter.n : (ARC_TABS.filter(function (t) { return t[0] === tab; })[0] || ['', '剧情回顾'])[1];
    $('pg-explore').innerHTML = '<section class="archive-page"><header class="crumb archive-head">' + (inside ? '<button type="button" class="btn ghost" data-archive-home>‹ 返回回顾首页</button><b>' + esc(name) + '</b>' : '<button type="button" class="btn ghost" id="arc-back">‹ 返回星际探索</button><b>剧情回顾</b>') + '</header><div class="archive-scroll arc-body" tabindex="0" aria-label="' + esc(inside ? name : '剧情回顾') + '">' + content + '</div></section>';
  }
  function arcMapEntryHTML() {
    var main = Object.keys(SITES).filter(function (id) { return !SITES[id].side; }), side = Object.keys(SITES).filter(function (id) { return SITES[id].side; });
    var nm = main.filter(function (id) { return prog(id).done; }).length, ns = side.filter(function (id) { return prog(id).done; }).length;
    return '<button type="button" class="mayar-tool" data-archive="1" title="已读主线 ' + nm + ' 段、支线 ' + ns + ' 段；剧情、画廊、音乐与角色回顾"><span aria-hidden="true">📖</span><b>剧情回顾</b></button>';
  }
  /* ---------- Wiki（2026-10-24）：顶栏入口，按图鉴编号列出所有精灵的全部技能，
   * 标出隐藏技能用什么道具解锁、等级上限用什么道具提升，以及精灵的获得方式；可以按属性筛选 ---------- */
  // 获得方式以独立条目保存，跳转时再次检查当前进度
  var SUM_RARE = { text: '圣晶石召唤：随机获得稀有精灵精元，在精灵保育仓孵化', go: 'summon|saint' };
  var WIKI_GET = {
    cooper: [{ text: '高地之王试炼历史累计结算伤害达到5000后，邀请莫格伦同行并完成命运线索续章；圣诞堆雪人第三轮成功堆出库珀或库珀菲尔获得雪晶石，1个兑换雪精怪精元，孵化8小时获得LV1雪精怪', go: 'snowman' }],
    leaf: [{ text: '初始精灵（三选一）' }, SUM_RARE],
    squid: [{ text: '初始精灵（三选一）' }, SUM_RARE],
    shroom: [{ text: '初始精灵（三选一）' }, SUM_RARE],
    kaleo: [SUM_RARE],
    turkey: [{ text: '在庞贝星 · 熔岩原放下一碗米饭后，刷新精灵时偶尔出现', go: 'rice|pp_lava' }, SUM_RARE],
    siren: [{ text: '在坎伯兰星 · 水面 · 冥岛吹响奇声号角后出现', go: 'horn|kb_surf|kb_isle' }, SUM_RARE],
    hauris: [{ text: '每天16:00–24:00切换探索场景时偶尔出现的神秘精灵「幽灵鱼」（LV10，可以捕捉）', go: 'mystery' }, SUM_RARE],
    phantom: [{ text: '圣晶石召唤：当期UP叶粒魔种的精元（每抽5%，第50抽必出），在精灵保育仓孵化', go: 'up|phantom' }],
    tagore: [{ text: '首次击败简单难度BOSS「泰戈尔」（荆楚号 · 襄阳 · 古城防卫部），获得LV10小胖虎', go: 'boss|tiger|0' }],
    barren: [{ text: '首次击败普通难度BOSS「荒芜」（芙罗拉星 · 盐碱地 · 地下实验室），获得LV10枯叶灵', go: 'boss|barren|1' }],
    glen: [{ text: '格伦高地 · 莫格伦处，用10个圣诞铃铛和1000个高地的认可兑换格伦的精元，再到精灵保育仓孵化', go: 'highland' }],
    clementi: [{ text: '首次击败普通难度BOSS「克莱门蒂」（庞贝星 · 饮火城），获得LV10克莱', go: 'boss|clementi|1' }],
    odo: [{ text: '首次击败普通难度BOSS「奥多亚克」（坎伯兰星 · 深海区），获得LV10奥多', go: 'boss|odo|1' }],
    leafcat: [{ text: '击败旅行精灵叶子喵有机会掉落叶片，完成世界任务「旅行猫」后才会出现', go: 'travel' }, { text: '5片叶子喵的叶片在黄石 · 冶炼坊合成精元，再到精灵保育仓孵化', go: 'forge|lcEssence' }],
    pluto: [{ text: '先驱之塔 · 代币商店：用先驱代币和死神代币兑换「帕努托尔的精元」，在精灵保育仓孵化', go: 'tower|shop' }],
    leiming: [{ text: '明明教官的试炼：明明代币抽奖第10、30、50、70……个奖池获得精元，在精灵保育仓孵化（10%是异色）', go: 'mmgacha' }],
    moon: [{ text: 'S1赛季限定奖励，目前暂时绝版' }],
    bone: [{ text: 'S1赛季限定奖励，目前暂时绝版' }],
    aegis: [{ text: '支线「明明教官的礼物」（荆楚号 · 襄阳 · 古城防卫部），获得LV10董之盾', go: 'quest|mingming' }],
    wild: [{ text: '世界任务「冰封深处的小精灵？」（白之星，读完第一章后开放），获得LV15亚哆', go: 'quest|iceYado' }, { text: '完成任务后，在永冻冰原化开封着亚哆的冰块并捕捉（LV20～25，每小时一次，配队需同时有草、火、水系精灵）', go: 'ice|wh_snow' }],
    firemouse: [{ text: '炙热核心里瑟瑟发抖的火月鼠：带3只火系精灵去和它说话，获得LV18火月鼠（每个账号一次）', go: 'fmgift|pp_city|pp_core' }],
    tiago: [{ text: '第一届做题大王争霸赛参赛奖励：在储存箱使用「神秘精灵兑换券」，兑换LV10尖盔虫', go: 'items|ctTicket' }, { text: '参赛选手使用「S1争霸赛精灵分享券」赠送好友LV10尖盔虫', go: 'items|ctShare' }],
    dragon: [{ text: '星际探索中暂时无法获得' }],
    inkarm: [{ text: '12月6日起，圣晶石召唤：当期UP邪恶水臂的精元（每抽5%，第50抽必出），保育仓孵化8小时', go: 'up|inkarm' }]
  };
  function wikiNo(s) { var n = (s.evo || []).map(function (e) { return e.no; }).filter(Boolean); return n.length ? +n[0] : 9999; }
  function wikiGet(sid) {
    var rows = (WIKI_GET[sid] || []).slice();
    if (sid === 'phantom' && SUMMON.banner(Date.now()).up !== 'phantom') rows = [{ text: '叶粒魔种已暂时绝版；已持有的精元仍可孵化，魔化之叶继续在召唤代币商店兑换', go: 'summon' }];
    WILD_REGIONS.forEach(function (R) {
      if (R.record) return;
      var base = (WILD[R.pool] || []).filter(function (w) { return w.sid === sid && w.w > 0; }), P = planetOf(R.planet);
      var label = (P ? P.name + ' · ' : '') + R.name;
      if (base.length) rows.push({ text: '野外捕捉：' + label + (base[0].rare ? '（稀有精灵）' : '') + (sid === 'leibniz' ? '，莱克有3%概率为异色' : ''), go: 'field|' + R.id });
      if (!base.length) (R.bgs || []).forEach(function (bk) {
        if (((typeof WILD_SCENE !== 'undefined' && WILD_SCENE[bk]) || []).some(function (w) { return w.sid === sid && w.w > 0; })) rows.push({ text: '野外捕捉：' + label + ' · ' + (BG_NAME[bk] || bk) + '（只在此场景出现）', go: 'field|' + R.id + '|' + bk });
      });
    });
    return rows.length ? rows : [{ text: '暂未开放获得' }];
  }
  function wikiRouteOpen(route) {
    if (!ready() || !route) return false;
    var q = route.split('|'), kind = q[0], id = q[1], R = regionById(id), S = SITES[id];
    if (['field', 'rice', 'horn', 'ice', 'fmgift'].indexOf(kind) >= 0) {
      if (!R || !regionOpen(R) || !planetOpen(planetOf(R.planet))) return false;
      if (kind === 'rice') return !!(acc.items.c_bowl > 0 || (acc.riceBowl && acc.riceBowl.rid === id));
      if (kind === 'horn') return acc.items.m_horn > 0;
      if (kind === 'ice') return prog('iceYado').done && teamHasType(['草', '火', '水']) && acc.iceH !== Math.floor(Date.now() / 3600000);
      if (kind === 'fmgift') return !acc.fmNpc && fmFireN() >= FMNPC.need;
      return true;
    }
    if (kind === 'snowman') return HIGHLAND.snowOpen(acc);
    if (kind === 'highland') return HIGHLAND.open(acc);
    if (kind === 'knight') return CHRISTMAS.knightOpen(acc);
    if (kind === 'christmas') return PVE.helenaOpen(acc) && (id === 'gifts' ? CHRISTMAS.sceneOpen(acc,1) : CHRISTMAS.sceneOpen(acc,2));
    if (kind === 'boss') return levelOpen(id, +q[2]) && !bossWon(id, +q[2]);
    if (kind === 'weekly') return WEEKLIES.some(function (w) { return w.boss === id && wkOpen(w); });
    if (kind === 'ewk') return weeklyOpen() && !!ewkType(id);
    if (kind === 'purge') return pwOpen();
    if (kind === 'quest') return !!S && unlocked(id) && !prog(id).done;
    if (kind === 'rank') return arenaOpen() && !rankRec().got[id];
    if (kind === 'arena' || kind === 'tokens') return arenaOpen();
    if (kind === 'tower') return planetOpen(planetOf('tower'));
    if (kind === 'items') return acc.items[id] > 0;
    if (kind === 'up') return SUMMON.banner(Date.now()).up === id;
    if (kind === 'summon' || kind === 'forge') return true;
    if (kind === 'mmgacha') return mmLive() && (!!acc.mm || mmOpen());
    if (kind === 'travel') { var t = travelAt(Date.now()); return travelOpen() && t.active && !travelDone(t.h); }
    if (kind === 'mystery') return mysteryTime() && WILD_REGIONS.some(function (R) { return !R.record && regionOpen(R) && planetOpen(planetOf(R.planet)); });
    return false;
  }
  function wikiSourceRows(rows, key) {
    return '<ul class="wk-sources">' + rows.map(function (r, i) { return '<li class="wk-source"><span>' + esc(r.text) + '</span>' + (wikiRouteOpen(r.go) ? '<button type="button" class="wk-source-go" data-wkgo="' + esc(key + '|' + i) + '" aria-label="前往获得页面：' + esc(r.text) + '" title="前往获得页面"><span aria-hidden="true">→</span></button>' : '') + '</li>'; }).join('') + '</ul>';
  }
  function wikiItemGet(k) {
    var inf = itemInfo(k), text = inf && inf.get || '';
    return text.split(/[；;]/).reduce(function (out, t) {
      t = t.trim(); var route = '', found, host = Object.keys(BOSSES).filter(function (id) { return capGem({ sid: BOSSES[id].sid }) === k; })[0];
      if (/格伦高地/.test(t)) route = 'highland';
      else if (/讨伐鲁普雷希特骑士/.test(t)) route = 'knight';
      else if (/Vanber的圣诞礼物/.test(t)) route = 'christmas|gifts';
      else if (/Threego的苏格兰杂货铺/.test(t)) route = 'christmas|shop';
      else if (k === 'crossEssence') route = 'field|hl_castle';
      else if (/竞技代币商店/.test(t)) route = 'tokens';
      else if (/先驱之塔.*(商店|兑换)/.test(t)) route = 'tower|shop';
      else if (/先驱之塔/.test(t)) route = 'tower|climb';
      else if (/召唤代币商店/.test(t)) route = 'summon|shop';
      else if (/圣晶石召唤/.test(t)) route = 'summon|saint';
      else if (/友情点召唤/.test(t)) route = 'summon|friend';
      else if (/地球日常挑战/.test(t)) route = 'ewk|地球';
      else if (/明明代币抽奖/.test(t)) route = 'mmgacha';
      else if (/冶炼坊/.test(t)) route = 'forge';
      else if (/兑换券/.test(t)) route = 'items|ctTicket';
      else if (/旅行精灵叶子喵/.test(t)) route = 'travel';
      else if (/幽灵鱼/.test(t)) route = 'mystery';
      else if (/化开.*冰块/.test(t)) route = 'ice|wh_snow';
      else if (/(?:每周|日常)挑战/.test(t)) { found = Object.keys(BOSSES).filter(function (id) { return t.indexOf(BOSSES[id].name) >= 0; })[0]; if (found || host) route = 'weekly|' + (found || host); else if (SPEC_EWK[k]) route = 'ewk|' + SPEC_EWK[k]; }
      else if (/瘴气驱逐战/.test(t)) route = 'purge';
      else if (/首次击败/.test(t)) { found = Object.keys(BOSSES).filter(function (id) { return t.indexOf(BOSSES[id].name) >= 0; })[0]; if (found || host) { found = found || host; if (/普通.*困难/.test(t)) {
        // 获取说明可能使用「普通 / 困难」或「普通…、困难…」，奖励和档位直接取BOSS规则。
        var parts = t.split('、困难'), boss = BOSSES[found];
        [1, 2].forEach(function (d) {
          var level = boss.lv && boss.lv[d], reward = level && level.reward && level.reward.items && level.reward.items[k];
          var label = d === 1 ? '普通' : '困难', text = reward != null ? '首次击败' + label + '难度的' + boss.name + '，获得' + itemName(k) + ' ×' + reward : d === 1 ? parts[0] : parts.length > 1 ? '首次击败困难难度的' + boss.name + parts[1].replace(/^难度/, '') : t;
          out.push({ text: text, go: 'boss|' + found + '|' + d });
        }); return out;
      } route = 'boss|' + found + '|' + (/普通/.test(t) ? 1 : /困难/.test(t) ? 2 : 0); } }
      else if (/支线/.test(t)) { found = Object.keys(SITES).filter(function (id) { return SITES[id].side && t.indexOf(SITES[id].chapter.split(' · ').pop()) >= 0; })[0]; if (found) route = 'quest|' + found; }
      else { found = WILD_REGIONS.filter(function (R) { var P = planetOf(R.planet); return !R.record && R.pool && P && t.indexOf(P.name) >= 0; })[0]; if (found) route = 'field|' + found.id; }
      if (t) out.push({ text: t, go: route }); return out;
    }, []);
  }
  function wikiItem(k, tail) { return '<div class="wk-it"><b>' + esc(itemName(k)) + '</b>' + (tail ? '<span class="wk-tail">' + esc(tail) + '</span>' : '') + '<small>获得方式</small>' + wikiSourceRows(wikiItemGet(k), 'item|' + k) + '</div>'; }
  function wikiSourceGo(route) {
    if (!wikiRouteOpen(route)) return false;
    var q = route.split('|'), kind = q[0], id = q[1];
    if (kind === 'snowman') { HSACC.goChristmas('snow'); return true; }
    if (kind === 'highland') { HSACC.goHighland(function () { HSCHRISTMAS.openHighland('shop'); }); return true; }
    if (kind === 'knight') { HSACC.goWonderland(HSCHRISTMAS.openKnight); return true; }
    if (kind === 'christmas') { goChristmas(id); return true; }
    if (kind === 'quest') {
      var S = SITES[id];
      if (S.planet !== 'jingchu' && planetOf(S.planet).wild) guideGo(id, 'story');
      else { ex.qtab = S.event ? 'event' : 'side'; ex.qsel = id; openQuests(); }
      return true;
    }
    if (kind === 'items') { ui.itSel = id; ui.itTab = 'all'; ui.itPage = 0; go('items'); return true; }
    if (kind === 'arena' || kind === 'rank' || kind === 'tokens') { go('arena', kind === 'rank' ? 'rank' : null, kind === 'tokens' ? openTokenShop : null); return true; }
    if (kind === 'mystery') { var region = WILD_REGIONS.filter(function (R) { return !R.record && regionOpen(R) && planetOpen(planetOf(R.planet)); })[0]; return wikiSourceGo('field|' + region.id); }
    if (kind === 'travel') { go('log'); ui.logSel = '获取精灵-旅行精灵叶子喵'; renderLog(); return true; }
    if (kind === 'purge') { go('log'); ui.logSel = '全服任务-坎伯兰星保卫战'; ui.logWar = 'pw'; renderLog(); return true; }
    if (kind === 'ewk') { ex.view = 'ewk'; ex.ewkT = id; go('explore'); return true; }
    if (['field', 'rice', 'horn', 'ice', 'fmgift'].indexOf(kind) >= 0) { var R = regionById(id), i = q[2] ? fieldBgs(R).indexOf(q[2]) : 0; enterField(id, Math.max(0, i)); return true; }
    if (kind === 'boss' || kind === 'weekly') { ex.boss = ex.bossK = id; if (kind === 'weekly') { ex.wk = WEEKLIES.findIndex(function (w) { return w.boss === id && wkOpen(w); }); ex.view = 'weekly'; } else { ex.view = 'boss'; ex.bossFrom = null; ex.bossD = +q[2]; } go('explore'); return true; }
    ex.planet = kind === 'tower' ? 'tower' : 'jingchu';
    ex.view = kind === 'tower' ? 'sites' : kind === 'mmgacha' ? 'mmGacha' : kind === 'up' ? 'summon' : kind;
    if (kind === 'tower') ex.twTab = id || 'shop';
    if (kind === 'summon' || kind === 'up') ex.sumTab = kind === 'up' ? 'saint' : id || 'saint';
    if (kind === 'forge' && id) { var r = forgeOf(id); if (r) ex.fgCat = forgeCatOf(r); }
    go('explore'); return true;
  }
  /* 2026-10-24：Wiki 改成和竞技对战「精灵图鉴」一样的样式：左边卡片网格（按图鉴编号），右边资料面板 */
  var WK = { sel: null, t: '', v: null };
  function wikiNoText(s) { var a = (s.evo || []).map(function (e) { return e.no; }).filter(Boolean); return a.length ? 'No.' + a[0] + (a.length > 1 ? '–' + a[a.length - 1] : '') : ''; }
  function wikiGrid(list) {
    return list.map(function (s) {
      var no = wikiNoText(s);
      return '<div class="cw"><button type="button" class="card' + (WK.sel === s.id ? ' sel' : '') + '" data-wks="' + s.id + '">' + (no ? '<span class="hgno">' + no + '</span>' : '') +
        '<img src="' + SPRITES[s.id] + '" alt=""><span class="nm">' + esc(s.name) + '</span><span class="meta">' + tchips(s.types) + '<span>种族值 ' + total(s) + '</span></span></button></div>';
    }).join('');
  }
  function wikiDetail(s) {
    if (!s) return '<p class="empty-note">点击左边的精灵，查看它的全部技能、特性、获得方式和培养道具。</p>';
    var v = WK.v != null && s.evo && s.evo[WK.v] ? WK.v : (s.evo ? evoLast(s) : 0), fin = !s.evo || isFin(s, v), ev = s.evo ? s.evo[v] : {};
    var odoF = s.id === 'odo' && fin ? (WK.of || '') : '';
    var vName = fin ? s.name : String(ev.n || s.name).replace('?', ''), vImg = odoImgAs(s.evo ? formImg(s, v) : SPRITES[s.id], odoF), vLore = ev.d || (fin ? s.lore || '' : '');
    var evo = '';
    if (s.evo && s.evo.length > 1) {
      evo = '<div class="evo"><div class="evo-head"><h4>进化链</h4><span class="hint">点击形态查看它的立绘和介绍</span></div><ol class="evo-row' + (s.evo.length === 2 ? ' n2' : '') + '">' + s.evo.map(function (e, i) {
        var n = isFin(s, i) ? s.name : String(formRawName(s, i) || s.name).replace('?', '');
        return (i ? '<li class="evo-arrow" aria-hidden="true"><span>LV' + e.lv + '</span></li>' : '') + '<li><button type="button" class="evo-card' + (isFin(s, i) ? ' final' : '') + (i === v ? ' cur' : '') + '" data-wkv="' + i + '"><span class="evo-img"><img src="' + formImg(s, i) + '" alt=""></span>' +
          '<span class="evo-name">' + esc(n) + '</span><span class="evo-lv">' + (e.no ? 'No.' + e.no + ' · ' : '') + stageLabel(s, i) + ' · ' + (i === 0 ? 'LV1 起' : 'LV' + e.lv + ' 进化') + '</span></button></li>';
      }).join('') + '</ol></div>';
    }
    var stats = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map(function (k) { var b = s.base[k]; return '<span>' + BASE_NAME[k] + '</span><span>' + b + '</span><span class="bar"><i style="width:' + Math.min(100, b / 150 * 100) + '%"></i></span><span class="real">LV100：' + calcStat(b, k) + '</span>'; }).join('') + '<span class="sum">种族值总和 ' + total(s) + '</span>';
    var mv = function (n, i, hid) {
      var m = M[odoMoveAs(n, odoF)] || M[n]; if (!m) return ''; var shown = m.name || n;
      var how = hid ? (HL_GATED[s.id] ? '道具解锁' : 'LV50' + (LEARN[n] ? ' · ' + LEARN[n] : '')) : 'LV' + (i ? i * 5 : 1);
      return '<div class="mrow wk-mrow' + (hid ? ' hid' : '') + '"><span class="wk-lv">' + esc(how) + '</span><span class="l1"><span class="mn">' + esc(shown) + '</span>' + tchips([m.type]) + '<span class="mm">' + m.cat + (m.power ? ' · 威力' + m.power : '') + (m.pri ? ' · 先制+' + m.pri : '') + ' · PP' + m.pp + '</span>' + (hid ? '<span class="tag">隐藏</span>' : '') + '</span><span class="md">' + esc(m.d || '') + '</span></div>';
    };
    var jade = Object.keys(USE_ITEMS).filter(function (k) { return USE_ITEMS[k].kind === 'jade' && (USE_ITEMS[k].sids || []).indexOf(s.id) >= 0; });
    var cap = capGem({ sid: s.id });
    return '<span class="tape r"></span>' +
      '<div class="d-head"><div class="d-art wk-zoomable" data-wkzoom="1" title="点击查看大图"><img src="' + vImg + '" alt="' + esc(vName) + '"></div><div><h3>' + (ev.no ? '<span class="dexno">No.' + ev.no + '</span>' : '') + esc(vName) + '</h3>' + tchips(s.types) +
      (s.evo && !fin ? '<p class="formnote">' + stageLabel(s, v) + '形态 · 下方的能力、特性和技能按最终形态「' + esc(s.name) + '」显示</p>' : '') + (vLore ? '<p class="lore">' + esc(vLore) + '</p>' : '') + '</div></div>' +
      '<div class="wk-get2"><b>获得方式</b>' + wikiSourceRows(wikiGet(s.id), 'mon|' + s.id) + '</div>' + evo +
      '<div class="stats">' + stats + '</div>' +
      (s.ability ? '<div class="trait"><p><b>特性 · ' + esc(s.ability.n) + '</b>　<span class="blue">' + esc(s.ability.d || '') + '</span></p></div>' : '') +
      '<div><div class="moves-head"><h4>全部技能</h4><span class="hint">普通技能按等级习得；带「隐藏」的要另外领悟</span></div>' + (s.id === 'odo' && fin ? odoTabs(odoF, 'data-wkof') : '') + '<div class="mlist">' +
      (s.moves || []).map(function (n, i) { return mv(n, i, false); }).join('') + (s.hidden || []).map(function (n) { return mv(n, 0, true); }).join('') + '</div></div>' +
      '<div class="wk-items2"><h4>培养道具</h4><p class="wk-lab">隐藏技能解锁</p>' + (jade.length ? jade.map(function (k) { return wikiItem(k, USE_ITEMS[k].cost + ' 个领悟一个'); }).join('') : '<p class="hint">' + (HL_GATED[s.id] ? '暂无' : '不需要道具，LV50 习得') + '</p>') +
      '<p class="wk-lab">等级上限提升</p>' + (cap ? wikiItem(cap, CAP_STEPS.map(function (c0) { return 'LV' + c0.lv + ' 需 ' + c0.jade + ' 个'; }).join('，')) : '<p class="hint">暂无（上限 LV' + BASE_CAP + '）</p>') + '</div>' +
      '<section><h4>生活技能</h4>' + lifeHTML({ sid:s.id }, v) + '</section>';
  }
  // Wiki · 异常状态（2026-11-02）：说明取自对战引擎的 ST_DESC，相关技能只列精灵能学会的
  var WK_ST_GROUP = [['控制类', '中了之后不能行动', ['害怕', '麻痹', '冰冻', '睡眠', '石化', '疲惫']], ['持续伤害类', '每回合结束时损失体力', ['烧伤', '冻伤', '中毒', '寄生', '溺水', '流血']], ['干扰类', '能行动，但会出岔子', ['失明', '混乱']]];
  function wikiStatus() {
    var learn = {}; SP.concat(EXTRA_SP).forEach(function (s) { if (!s || !s.id || s.placeholder) return; (s.moves || []).concat(s.hidden || []).forEach(function (n) { (learn[n] = learn[n] || []).indexOf(s.name) < 0 && learn[n].push(s.name); }); });
    var rel = function (k) { return Object.keys(learn).filter(function (n) { var m = M[n]; return m && ((m.status && m.status.k === k) || (m.d && m.d.indexOf(k) >= 0)); }); };
    var seen = {}, html = '<p class="hint">异常状态都有持续回合数，到期自动解除。同属性的精灵会免疫对应的状态（见各条说明）。点上方「精灵资料」可以查看会这些技能的精灵。</p>';
    var card = function (k) { seen[k] = 1; var r = rel(k); return '<div class="wk-stc"><b>' + esc(k) + '</b><p>' + esc(ST_DESC[k]) + '</p>' + (r.length ? '<small>相关技能：' + r.map(function (n) { return '<span title="' + esc(learn[n].join('、')) + '">' + esc(n) + '</span>'; }).join('') + '</small>' : '') + '</div>'; };
    WK_ST_GROUP.forEach(function (g) { var ks = g[2].filter(function (k) { return ST_DESC[k]; }); if (ks.length) html += '<h4 class="wk-sth">' + g[0] + '<span class="hint">' + g[1] + '</span></h4><div class="wk-stg">' + ks.map(card).join('') + '</div>'; });
    var rest = Object.keys(ST_DESC).filter(function (k) { return !seen[k]; });
    if (rest.length) html += '<h4 class="wk-sth">其他</h4><div class="wk-stg">' + rest.map(card).join('') + '</div>';
    return html;
  }
  function wikiMarks() {
    var html = '<p class="hint">印记是附着在精灵身上、换下场后仍保留的战斗效果，分为正面与负面两类</p>';
    [true, false].forEach(function (negative) {
      html += '<h4 class="wk-sth">' + (negative ? '负面印记' : '正面印记') + '</h4><div class="wk-stg">' + BATTLE_MARKS.filter(function (m) { return m.negative === negative; }).map(function (m) {
        return '<article class="wk-stc wk-mark" data-mark="' + m.key + '"><b>' + esc(m.n) + '</b><p>【印记】' + esc(m.d) + '</p><small>相关技能／来源：' + m.moves.map(function (n) { return '<span>' + esc(n) + '</span>'; }).join('') + '</small></article>';
      }).join('') + '</div>';
    });
    return html;
  }
  function wikiTypes() {
    var all = Object.keys(TYPE_COLOR), type = all.indexOf(WK.type) >= 0 ? WK.type : '火', defending = WK.typeSide === 'defend';
    WK.type = type;
    function column(side) {
      var selected = (side === 'defend') === defending;
      return '<div class="wk-type-column" role="group" aria-label="' + (side === 'attack' ? '攻击方属性' : '受击方属性') + '"><h3>' + (side === 'attack' ? '攻击方' : '受击方') + '</h3>' + all.map(function (t) {
        var n = selected ? 1 : defending ? eff(t,type) : eff(type,t), on = selected && type === t;
        return '<button type="button" class="wk-type-button' + (on ? ' on' : '') + (!selected && n !== 1 ? n > 1 ? ' strong' : ' resist' : '') + '" data-wktype="' + t + '" data-wktype-side="' + side + '" aria-pressed="' + on + '" aria-label="' + (side === 'attack' ? '攻击方' : '受击方') + '：' + t + '系' + (!selected && n !== 1 ? '，伤害' + n + '倍' : '') + '" style="--type-color:' + TYPE_COLOR[t] + '"><span><i aria-hidden="true"></i>' + t + '</span><small>' + (!selected && n !== 1 ? '×' + n : '') + '</small></button>';
      }).join('') + '</div>';
    }
    var relations = all.map(function (t) { var n = defending ? eff(t,type) : eff(type,t); return n === 1 ? '' : t + '系×' + n; }).filter(Boolean).join('、');
    return '<div class="wk-type-heading"><p class="wk-type-intro">点选左侧查进攻，点选右侧查防守；箭头始终由攻击方指向受击方。</p><div class="wk-type-legend"><span class="strong">→ 克制 ×2</span><span class="resist">→ 抵抗 ×0.5</span><span class="immune">⇢ 免疫 ×0</span><span>无连线：正常 ×1</span></div></div>' +
      '<p class="wk-type-selection" role="status" aria-live="polite"><b>' + type + '系 · ' + (defending ? '受击方' : '攻击方') + '</b><span>' + (defending ? '查看指向它的攻击' : '查看它对各属性的攻击') + '</span><span class="sr-only">' + (relations || '对所有属性均为正常伤害') + '</span></p>' +
      '<div class="wk-type-diagram">' + column('attack') + '<div class="wk-type-gap" aria-hidden="true"></div>' + column('defend') + '<svg class="wk-type-lines" aria-hidden="true" focusable="false"></svg></div>' +
      '<section class="wk-type-rules"><h3>双属性倍率怎么算？</h3><p>先分别查询攻击属性对两项受击属性的倍率。只有一项不是×1时，取平均；两项都不是×1时，相乘。</p><div class="wk-type-rule-grid">' +
      [['克制＋正常','(2＋1)÷2＝1.5'],['克制＋克制','2×2＝4'],['抵抗＋正常','(0.5＋1)÷2＝0.75'],['抵抗＋抵抗','0.5×0.5＝0.25'],['克制＋抵抗','2×0.5＝1'],['正常＋正常','1×1＝1']].map(function (r) { return '<div><span>' + r[0] + '</span><b>' + r[1] + '倍</b></div>'; }).join('') +
      '</div><h4>如果包含免疫</h4><p>只有一项免疫时，将该项视为×0.25，直接与另一项相乘，不再取平均。</p><div class="wk-type-rule-grid immunity">' +
      [['免疫＋克制','0.25×2＝0.5'],['免疫＋正常','0.25×1＝0.25'],['免疫＋抵抗','0.25×0.5＝0.125']].map(function (r) { return '<div><span>' + r[0] + '</span><b>' + r[1] + '倍</b></div>'; }).join('') +
      '</div><p class="wk-type-note">单属性免疫、双属性两项都免疫，仍为0倍。例：火打草／超能为1.5倍；电打水／机械为4倍；电打水／地面为0.5倍。</p></section>';
  }
  function wikiTypeLines(d) {
    var graph = d.querySelector('.wk-type-diagram'), svg = d.querySelector('.wk-type-lines');
    if (!graph || !svg || !graph.getClientRects().length) return;
    var box = graph.getBoundingClientRect(), defending = WK.typeSide === 'defend', type = WK.type;
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    var defs = '<defs><marker id="wk-arrow-strong" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor"/></marker><marker id="wk-arrow-resist" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor"/></marker></defs>';
    var lines = [], labels = [];
    Object.keys(TYPE_COLOR).forEach(function (t) {
      var attack = defending ? t : type, defend = defending ? type : t, n = eff(attack,defend);
      if (n === 1) return;
      var left = graph.querySelector('[data-wktype-side="attack"][data-wktype="' + attack + '"]').getBoundingClientRect(), right = graph.querySelector('[data-wktype-side="defend"][data-wktype="' + defend + '"]').getBoundingClientRect();
      var x1 = left.right - box.left + 2, y1 = left.top + left.height/2 - box.top, x2 = right.left - box.left - 4, y2 = right.top + right.height/2 - box.top, gap = x2-x1, cls = n > 1 ? 'strong' : 'resist', labelX = defending ? x1 + 27 : x2 - 27, labelY = defending ? y1 : y2;
      lines.push('<path class="wk-type-line ' + cls + (n === 0 ? ' immune' : '') + '" data-attack="' + attack + '" data-defend="' + defend + '" data-multiplier="' + n + '" d="M ' + x1 + ' ' + y1 + ' C ' + (x1+gap*.45) + ' ' + y1 + ', ' + (x2-gap*.45) + ' ' + y2 + ', ' + x2 + ' ' + y2 + '" marker-end="url(#wk-arrow-' + cls + ')"><title>' + attack + ' → ' + defend + '：' + n + '倍</title></path>');
      labels.push('<g class="wk-type-line-label ' + cls + '" transform="translate(' + labelX + ' ' + labelY + ')"><rect x="-19" y="-9" width="38" height="18" rx="8"/><text text-anchor="middle" dominant-baseline="central">×' + n + '</text></g>');
    });
    svg.innerHTML = defs + lines.join('') + labels.join('');
    svg.querySelector('#wk-arrow-strong').style.color = 'var(--red)'; svg.querySelector('#wk-arrow-resist').style.color = 'var(--blue)';
  }
  function openWiki() {
    var old = $('wiki-dlg'); if (old) { if (old.wikiClose) old.wikiClose(); else old.remove(); }
    var list = SP.concat(EXTRA_SP).filter(function (s) { return s && s.id && s.id !== 'dummy' && !s.placeholder && SPRITES[s.id]; }).sort(function (a, b) { var x = wikiNo(a), y = wikiNo(b); return (x === 9999) - (y === 9999) || y - x; });
    var types = []; list.forEach(function (s) { s.types.forEach(function (t) { if (types.indexOf(t) < 0) types.push(t); }); });
    if (!WK.sel || !SPMAP[WK.sel]) WK.sel = list[0] && list[0].id;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'wiki-dlg';
    d.innerHTML = '<div class="soc-box wiki-box" role="dialog" aria-modal="true" aria-label="Wiki"><span class="tape l"></span><span class="tape r"></span><div class="wk-top"><h2>Wiki</h2><button type="button" class="btn ghost" data-wkx="1">关闭</button></div><div class="wk-parts" role="tablist" aria-label="Wiki分类">' +
      [['mon', '精灵资料'], ['st', '异常状态'], ['mark', '印记'], ['type', '属性克制']].map(function (x) { return '<button type="button" role="tab" data-wkpart="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div><div class="wk-content">' +
      '<div class="wk-st" hidden></div><div class="wk-marks" hidden></div><div class="wk-types" hidden></div><div class="wk-filter"></div><div class="build wk-build"><div><p class="hint" id="wk-cnt"></p><div class="dex-grid" id="wk-grid"></div></div><article class="detail" id="wk-detail"></article></div></div></div>';
    document.body.appendChild(d);
    var content = d.querySelector('.wk-content'), scrolls = {}, typeFrame = 0;
    function scheduleTypeLines() { cancelAnimationFrame(typeFrame); typeFrame = requestAnimationFrame(function () { if (d.isConnected) wikiTypeLines(d); }); }
    var typeObserver = new ResizeObserver(scheduleTypeLines); typeObserver.observe(d.querySelector('.wk-types'));
    function closeWiki() { typeObserver.disconnect(); cancelAnimationFrame(typeFrame); d.remove(); }
    d.wikiClose = closeWiki;
    var draw = function (scroll) {
      var st = WK.part === 'st', typing = WK.part === 'type', marking = WK.part === 'mark';
      d.querySelectorAll('[data-wkpart]').forEach(function (b) { var on = (WK.part || 'mon') === b.dataset.wkpart; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
      d.querySelector('.wk-st').hidden = !st; d.querySelector('.wk-marks').hidden = !marking; d.querySelector('.wk-types').hidden = !typing; d.querySelector('.wk-filter').hidden = st || typing || marking; d.querySelector('.wk-build').hidden = st || typing || marking;
      if (marking) { d.querySelector('.wk-marks').innerHTML = wikiMarks(); return; }
      if (typing) { d.querySelector('.wk-types').innerHTML = wikiTypes(); scheduleTypeLines(); return; }
      if (st) { d.querySelector('.wk-st').innerHTML = wikiStatus(); return; }
      var L = WK.t ? list.filter(function (s) { return s.types.indexOf(WK.t) >= 0; }) : list;
      d.querySelector('.wk-filter').innerHTML = '<button type="button" class="chip' + (WK.t ? '' : ' on') + '" data-wkt="">全部</button>' + types.map(function (t) { return '<button type="button" class="chip' + (WK.t === t ? ' on' : '') + '" data-wkt="' + esc(t) + '">' + esc(t) + '</button>'; }).join('');
      d.querySelector('#wk-cnt').textContent = '共 ' + L.length + ' 系精灵，按图鉴编号排列。';
      d.querySelector('#wk-grid').innerHTML = wikiGrid(L);
      var det = d.querySelector('#wk-detail'), sp = SPMAP[WK.sel];
      try { det.innerHTML = wikiDetail(sp); } catch (err) { det.innerHTML = '<p class="hint">这一条资料读取出错：' + esc(err && err.message || String(err)) + '</p>'; }
      if (scroll) { content.scrollTo({ top: content.scrollTop + det.getBoundingClientRect().top - content.getBoundingClientRect().top - 10, behavior: 'smooth' }); }
    };
    var selectPart = function (part) {
      scrolls[WK.part || 'mon'] = content.scrollTop;
      WK.part = part;
      draw(false); content.scrollTop = scrolls[part] || 0;
    };
    draw(false);
    d.querySelector('.wk-parts').addEventListener('keydown', function (e) {
      var b = e.target.closest('[data-wkpart]'); if (!b) return;
      var tabs = Array.prototype.slice.call(this.querySelectorAll('[data-wkpart]')), i = tabs.indexOf(b);
      if (e.key === 'ArrowRight') i = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') i = (i + tabs.length - 1) % tabs.length;
      else if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = tabs.length - 1;
      else return;
      e.preventDefault(); selectPart(tabs[i].dataset.wkpart); tabs[i].focus();
    });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-wkx]')) { closeWiki(); return; }
      var source = e.target.closest('[data-wkgo]');
      if (source) {
        var path = source.dataset.wkgo.split('|'), rows = path[0] === 'mon' ? wikiGet(path[1]) : wikiItemGet(path[1]), row = rows[+path[2]];
        if (!row || !wikiRouteOpen(row.go)) { draw(false); return; }
        closeWiki(); wikiSourceGo(row.go); return;
      }
      var pt = e.target.closest('[data-wkpart]'); if (pt) { selectPart(pt.dataset.wkpart); return; }
      var type = e.target.closest('[data-wktype]'); if (type) {
        WK.type = type.dataset.wktype; WK.typeSide = type.dataset.wktypeSide;
        var top = content.scrollTop; draw(false); content.scrollTop = top;
        d.querySelector('[data-wktype-side="' + WK.typeSide + '"][data-wktype="' + WK.type + '"]').focus({ preventScroll:true }); return;
      }
      var b = e.target.closest('[data-wkt]'); if (b) { WK.t = b.dataset.wkt || ''; draw(false); return; }
      var c = e.target.closest('[data-wks]'); if (c) { WK.sel = c.dataset.wks; WK.v = null; WK.of = ''; draw(true); return; }
      var of = e.target.closest('[data-wkof]'); if (of) { WK.of = of.dataset.wkof || ''; draw(false); return; }
      var v = e.target.closest('[data-wkv]'); if (v) { WK.v = +v.dataset.wkv; draw(false); return; }
      var z = e.target.closest('[data-wkzoom]'); if (z) { var zi = z.querySelector('img'); if (zi) wikiZoom(zi.src, zi.alt); }
    });
  }
  // Wiki 里点立绘看大图（2026-11-02）
  function wikiZoom(src, name) {
    var o = $('wk-zoom'); if (o) o.remove();
    var z = document.createElement('div'); z.id = 'wk-zoom'; z.className = 'wk-zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', '精灵大图');
    z.innerHTML = '<figure><img src="' + src + '" alt="' + esc(name || '') + '"><figcaption>' + esc(name || '') + '</figcaption></figure><button type="button" class="lb-close" aria-label="关闭">×</button>';
    document.body.appendChild(z);
    var close = function () { z.remove(); document.removeEventListener('keydown', key, true); };
    var key = function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', key, true);
    z.addEventListener('click', close);
  }
  document.addEventListener('click', function (e) {   // 奥多亚克：背包 / 仓库资料里切换查看的形态
    var b = e.target.closest && e.target.closest('[data-odof]'); if (!b) return;
    var u = +b.dataset.odof, m = mon(u), det = b.closest('.detail'), inBag = b.closest('#bag-panel, #bag-detail, #store-detail'); if (!m || (!det && !inBag)) return;
    ui.odoF = { u: u, f: b.dataset.of || '' };
    if (inBag) renderProfile(); else det.innerHTML = monDetail(m);
  });
  // 2026-10-24：改成在 document 上监听（按钮被重新渲染也不会失效），出错时把原因提示出来
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('#wiki-btn')) return;
    try { openWiki(); } catch (err) { var o = $('wiki-dlg'); if (o) o.remove(); toast('Wiki 打开失败：' + (err && err.message || err)); try { console.error(err); } catch (e2) {} }
  });
  /* ---------- 活动 · 明明教官的试炼（2026-10-24，首个大型活动） ----------
   * 读完第十一段 → 活动任务「明明教官的试炼」（古城防卫部）→ 空间站「全息作战场地」开放（限时）。
   * 关卡按日期每天开放一个属性：水、火、草、电、冰；五个都开放后的第二天开放「明明的最终试炼」。
   * 每关打败对方 3 只精灵（按顺序上场，前两只弱一些，第三只强）；通常 / 高难两种难度；赢了给明明代币，每关每个难度首次通过另有奖励。
   * 明明代币在航行日志或场地里抽奖：10 个抽一次、100 个十连；每个奖池 20 个固定奖励，抽完进下一个奖池（每天最多解锁 100 个奖池）。
   * 存档 acc.mm = { clr: { '水:0': 首通时间 }, wins: 次数, g: { n 当前奖池, left [剩余奖励序号], d 日期, opened 今天解锁的奖池数 } } */
  var BJ_DAY = 86400000;
  // 活动的时间、关卡、奖励在 js/engine/pve.js（服务器和浏览器共用，2026-10-25）
  var MM = PVE.MM, MM_NICK = PVE.MM_NICK, MM_TEAM = PVE.MM_TEAM, MM_TEAM_HARD = PVE.MM_TEAM_HARD, MM_DIFF = PVE.MM_DIFF, MM_FINAL = PVE.MM_FINAL;
  MATS.mmTok = { name: '明明代币', d: '活动「明明教官的试炼」里通过关卡获得，可以在全息作战场地或航行日志里抽奖：10 个抽一次，100 个十连。' };
  MATS.e_leiming = { name: '雷明灯的精元', d: '明明代币抽奖第 10、30、50、70……个奖池里的奖励。放进神农架 · 精灵保育仓，孵化 8 小时后会诞生一只雷明灯，有 10% 的概率是异色。', hatch: { sid: 'leiming', lv: 1, min: 480 } };
  if (MON_ORDER.indexOf('mmEye') < 0) MON_ORDER.splice(MON_ORDER.indexOf('boneDust') + 1, 0, 'mmEye');
  ['mmTok', 'e_leiming'].forEach(function (k) { if (MAT_ORDER.indexOf(k) < 0) MAT_ORDER.push(k); });
  function mmRec() { if (!acc.mm) acc.mm = { clr: {}, wins: 0 }; if (!acc.mm.clr) acc.mm.clr = {}; return acc.mm; }
  function mmDay(t) { return Math.floor(((t || Date.now()) - MM.start) / BJ_DAY); }
  function mmLive() { var t = Date.now(); return t >= MM.start && t < MM.end; }
  function mmOpen() { return !!acc && prog('mmTrial').done && mmLive(); }
  function mmStageOpen(i) { return mmDay() >= i; }   // i = 0..4 五个属性，5 = 最终试炼
  function mmOpenText(i) { var t = MM.start + i * BJ_DAY, d = new Date(t + 8 * 3600e3); return (d.getUTCMonth() + 1) + ' 月 ' + d.getUTCDate() + ' 日开放'; }
  function mmFoes(type, d) { return PVE.mmFoes(type, d); }
  function mmFinalFoes() {
    var pool = []; MM.order.forEach(function (t) { ((MM_TEAM_HARD[t]) || MM_TEAM[t]).forEach(function (sid) { if (pool.indexOf(sid) < 0) pool.push(sid); }); });
    var a = pool[Math.floor(Math.random() * pool.length)], b; do { b = pool[Math.floor(Math.random() * pool.length)]; } while (b === a);
    return [{ sid: a, lv: 75, nick: MM_NICK[a] || null, boss: { mmGift: 1, pp: 99 } }, { sid: b, lv: 75, nick: MM_NICK[b] || null, boss: { mmGift: 1, pp: 99 } },
      { sid: 'leiming', lv: 85, nick: '明明教官的光霆主', maxhp: 4500, boss: { dr: 0.25, lmBoost: 1, focus: 1, pp: 99 } }];   // 2026-10-24：加强
  }
  function mmFoeSpec(x) {
    var mv = defaultMoves(x.sid, x.lv), o = { id: x.sid, lv: x.lv, moves: mv, nick: x.nick || form({ sid: x.sid, lv: x.lv }).name, img: SPRITES[x.sid], maxhp: x.maxhp, boss: x.boss };
    seeMon(x.sid, x.lv); return o;
  }
  function mmTokRange(d) { return d === 'f' ? MM_FINAL.tok : MM_DIFF[d].tok; }
  function mmStartRemote(key, d, tp) {
    var fin = key === 'final';
    if (!tp) { openTeamPrep('明明教官的试炼 · ' + (fin ? '明明的最终试炼' : key + '系关卡（' + MM_DIFF[d].n + '）'), function (x) { mmStartRemote(key, d, x); }); return; }   // 2026-10-27：先选助战和出战顺序
    pveRemote('mm', tpArgs({ key: key, d: d }, tp), { bg: BG.bridge_p, back: '全息作战场地' }, function (e, res) {
      var msg = [];
      if (e) {
        var r = e.rep;
        dailyHit('pve');
        if (r.res === 'win') {
          msg.push('通过了' + (fin ? '「明明的最终试炼」' : key + '系关卡（' + MM_DIFF[d].n + '）') + '！获得明明代币 ×' + r.tok + '。');
          if (r.first) msg.push('首次通过奖励：明明代币 ×' + r.first.tok + '、累积经验 ×' + fmt(r.first.exp) + '、圣晶石 ×' + (r.first.core || 1) + '。');
          if (r.grail) msg.push('所有属性关卡的通常难度都通过了！明明教官送你 1 个圣杯，已经发到邮箱。');
        }
        msg = msg.concat(xpMsg(r.xp));
        save();
      } else if (res === 'void') msg.push('这场对战作废了。');
      bossBack('mmArena', function () {});
      if (msg.length) toast(msg.join(''));
      if (e || res !== 'void') setTimeout(function () { mmAgain(key, d, tp); }, 400);   // 2026-10-27：同样的阵容再来一局？
    });
  }
  function mmAgain(key, d, tp, tries) {
    if (!mmOpen() || ex.fighting || page !== 'explore' || ex.view !== 'mmArena') return;
    if (document.querySelector('.soc-dlg')) { if ((tries || 0) < 600) setTimeout(function () { mmAgain(key, d, tp, (tries || 0) + 1); }, 400); return; }   // 先等战斗奖励面板关掉，再问（每个关卡、每种难度都会问）
    var L = tpValid(tp); if (!L) return;
    var fin = key === 'final', dlg = document.createElement('div'); dlg.className = 'soc-dlg'; dlg.id = 'mm-again';
    dlg.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" aria-label="再来一局"><span class="tape l"></span><span class="tape r"></span><span class="step">明明教官的试炼</span><h2>再来一局？</h2>' +
      '<p>用相同的阵容（包括助战）和首发，再挑战一次' + (fin ? '「明明的最终试炼」' : key + '系关卡（' + MM_DIFF[d].n + '）') + '。</p>' +
      '<div class="tp-again">' + L.map(function (e, i) { var f = e.m ? form(e.m) : form(e.h.mon); return '<span class="tp-mini' + (i ? '' : ' lead') + '"><img src="' + f.img + '" alt=""><small>' + (i ? '' : '首发 · ') + esc(f.name) + (e.h ? '（助战）' : '') + '</small></span>'; }).join('') + '</div>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-agx="1">不了</button><button type="button" class="btn" data-agedit="1">调整阵容</button><button type="button" class="btn primary" data-aggo="1">再来一局</button></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function (ev) {
      if (ev.target === dlg || ev.target.closest('[data-agx]')) { dlg.remove(); return; }
      if (ev.target.closest('[data-agedit]')) { dlg.remove(); mmStartRemote(key, d); return; }
      if (ev.target.closest('[data-aggo]')) { dlg.remove(); mmStartRemote(key, d, tp); }
    });
  }
  function mmStart(key, d) {   // key = 属性 或 'final'
    if (!mmOpen()) return;
    if (srvMode()) return mmStartRemote(key, d ? 1 : 0);
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var fin = key === 'final', foes = fin ? mmFinalFoes() : mmFoes(key, d), a = foes.map(mmFoeSpec);
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: 'mm', p: team.map(storyMon), a: a, foe: '明明教官的试炼', diff: fin ? '明明的最终试炼' : key + '系关卡 · ' + MM_DIFF[d].n, ordered: true, bgm: fin || d === 1 ? 'mingBattle2' : 'mingBattle1', bgmAt: { 2: fin || d === 1 ? 'mingFinal2' : 'mingFinal1' },   // 高难和最终试炼：MingBattle2 → 第三只 MingFinalBattle2
      items: invCopy(), onItem: useInv, bg: BG.bridge_p, back: '全息作战场地',
      onEnd: function (res, seen, downs) {
        var msg = [], R = mmRec(), ck = fin ? 'final' : key + ':' + d;
        dailyHit('pve');
        if (res === 'win') {
          var rg = mmTokRange(fin ? 'f' : d), tok = rg[0] + Math.floor(Math.random() * (rg[1] - rg[0] + 1)), it = { mmTok: tok };
          R.wins = (R.wins || 0) + 1;
          msg.push('通过了' + (fin ? '「明明的最终试炼」' : key + '系关卡（' + MM_DIFF[d].n + '）') + '！获得明明代币 ×' + tok + '。');
          if (!R.clr[ck]) {
            R.clr[ck] = Date.now(); var F = fin ? MM_FINAL.first : MM_DIFF[d].first;
            var gc = fin ? PVE.MM_CORE.fin : PVE.MM_CORE.lv; earn('mmFirst', ck, { exp: F.exp, items: { mmTok: F.tok, g_core: gc } });
            msg.push('首次通过奖励：明明代币 ×' + F.tok + '、累积经验 ×' + fmt(F.exp) + '、圣晶石 ×' + gc + '。');
          }
          earn('mm', '', { items: it });
        }
        msg = msg.concat(battleRewards(team, seen, downs));
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = 'mmArena';
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg.length) toast(msg.join(''));
      } });
  }
  function mmLeftText() { var ms = MM.end - Date.now(), dd = Math.floor(ms / BJ_DAY), h = Math.floor(ms % BJ_DAY / 3600000); return ms <= 0 ? '已结束' : '剩余 ' + (dd ? dd + ' 天 ' : '') + h + ' 小时'; }
  function renderMmArena() {
    var R = mmRec(), tok = acc.items.mmTok || 0;
    var stage = function (t, i) {
      var open = mmStageOpen(i), f = MM_TEAM[t], img = SPRITES[f[2]];
      return '<article class="mm-st' + (open ? '' : ' locked') + '"><span class="tape r"></span><div class="mm-art">' + (open ? '<img src="' + img + '" alt="">' : '<span class="mm-lock">🔒</span>') + '</div><div class="mm-txt"><h3>' + t + '系关卡</h3>' +
        (open ? '<p class="hint">对手：' + f.map(function (sid) { return esc(MM_NICK[sid] || SPMAP[sid].name); }).join('、') + '</p><div class="mm-btns">' + MM_DIFF.map(function (D, d) { var c = R.clr[t + ':' + d]; return '<button type="button" class="btn' + (d ? ' primary' : '') + '" data-mmgo="' + t + '" data-d="' + d + '">' + D.n + (c ? ' ✓' : '') + '</button>'; }).join('') + '</div>'
          : '<p class="hint">' + mmOpenText(i) + '</p>') + '</div></article>';
    };
    var finOpen = mmStageOpen(5);
    $('pg-explore').innerHTML = '<div class="crumb"><button type="button" class="btn ghost" id="mm-back">‹ 返回' + (ex.mmFrom === 'holo' ? '全息作战' : '空间站') + '</button><b>空间站 · 全息作战场地</b><span class="hint">限时活动 · ' + mmLeftText() + '</span></div>' +
      '<div class="mm-bar"><span>明明代币 <b>' + fmt(tok) + '</b></span><button type="button" class="btn primary" data-mmgacha="1">去抽奖</button></div>' +
      '<div class="mm-grid">' + MM.order.map(stage).join('') +
      '<article class="mm-st final' + (finOpen ? '' : ' locked') + '"><span class="tape r"></span><div class="mm-art">' + (finOpen ? '<img src="' + SPRITES.leiming + '" alt="">' : '<span class="mm-lock">🔒</span>') + '</div><div class="mm-txt"><h3>明明的最终试炼</h3>' +
        (finOpen ? '<p class="hint">最后，明明教官会亲自带着光霆主上场。</p><div class="mm-btns"><button type="button" class="btn primary" data-mmgo="final" data-d="0">挑战' + (R.clr.final ? ' ✓' : '') + '</button></div>'
          : '<p class="hint">' + mmOpenText(5) + '</p>') + '</div></article></div>';
  }
  /* ----- 明明代币抽奖 ----- */
  function mmPool(n) { return TX.mmPool(n); }   // 奖池内容在 js/engine/tx.js
  function mmPrizeText(z) { return z.exp ? '累积经验 ×' + fmt(z.exp) : Object.keys(z.items).map(function (k) { return itemName(k) + ' ×' + z.items[k]; }).join('、'); }
  function mmG() { return TX.mmG(acc, Date.now()); }
  var MM_POOL_DAY = TX.D.MM_POOL_DAY;
  function mmDraw(times) {
    var cost = TX.D.MM_COST * times;
    if ((acc.items.mmTok || 0) < cost) { toast('明明代币不够，需要 ' + cost + ' 个。'); return; }
    txRun('mm', { times: times }, function (r) {   // 抽奖规则在 js/engine/tx.js，由服务器掷随机数
      var got = r.got.map(function (z) { return (z.big ? '★ ' : '') + mmPrizeText(z); });
      renderRes();
      igSeen();
      if (got.length) mmShowDraw(got, r.stop); else if (r.stop) toast(r.stop);
      if (ex.view === 'mmGacha') renderMmGacha();
    });
  }
  function mmShowDraw(got, stop) {
    var d = document.createElement('div'); d.className = 'soc-dlg';
    d.innerHTML = '<div class="soc-box side-new" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span><span class="step">明明代币抽奖</span><h2>抽到了 ' + got.length + ' 个奖励</h2><ul class="mm-got">' + got.map(function (t) { return '<li' + (t.indexOf('★') === 0 ? ' class="big"' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ul>' + (stop ? '<p class="hint">' + esc(stop) + '</p>' : '') +
      '<div class="soc-foot"><button type="button" class="btn primary" data-gotx="1">好的</button></div></div>';
    document.body.appendChild(d);
    HSREWARD.reveal(d, '.mm-got > li');
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-gotx]')) d.remove(); });
  }
  function renderMmGacha() {
    var G = mmG(), P = mmPool(G.n), tok = acc.items.mmTok || 0;
    $('pg-explore').innerHTML = '<div class="crumb"><button type="button" class="btn ghost" id="mmg-back">‹ 返回' + (ex.mmFrom === 'log' ? '航行日志' : ex.mmFrom === 'holo' ? '全息作战' : '全息作战场地') + '</button><b>明明代币抽奖 · 第 ' + G.n + ' 个奖池</b></div>' +
      '<div class="mm-bar"><span>明明代币 <b>' + fmt(tok) + '</b></span><span>剩余 <b>' + G.left.length + '</b> / 20</span><span class="hint">今天已解锁 ' + G.opened + ' / ' + MM_POOL_DAY + ' 个新奖池</span>' +
      '<button type="button" class="btn" data-mmdraw="1"' + (tok >= 10 ? '' : ' disabled') + '>抽一次（10）</button><button type="button" class="btn primary" data-mmdraw="10"' + (tok >= 100 ? '' : ' disabled') + '>十连抽（100）</button></div>' +
      '<ol class="mm-pool">' + P.map(function (z, i) { var left = G.left.indexOf(i) >= 0; return '<li class="' + (left ? '' : 'got') + (z.big ? ' big' : '') + '"><span class="mmp-ic">' + H.itemIcon(z.exp ? 'exp' : Object.keys(z.items)[0]) + '</span><span class="mmp-t">' + esc(mmPrizeText(z)) + '</span>' + (left ? '' : '<em>已抽到</em>') + '</li>'; }).join('') + '</ol>';
  }
  function mmEventPop() {
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'mm-pop';
    d.innerHTML = '<div class="soc-box side-new" role="dialog" aria-modal="true" aria-label="新活动"><span class="tape l"></span><span class="tape r"></span><span class="step">新活动</span><h2>明明教官的试炼</h2>' +
      '<p>首个大型活动开始了！先到荆楚号 · 襄阳 · 古城防卫部，完成活动任务「明明教官的试炼」。</p><p class="hint">之后可以在空间站的全息作战场地挑战水、火、草、电、冰五个属性的关卡（每天开放一个），赢取明明代币抽奖。活动' + mmLeftText() + '。</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-mmx="1">知道了</button><button type="button" class="btn primary" data-mmpopgo="1">去古城防卫部</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-mmx]')) { d.remove(); return; }
      if (e.target.closest('[data-mmpopgo]')) { d.remove(); ex.planet = 'jingchu'; go('explore'); teleport('襄阳'); }
    });
  }
  /* ---------- 全息作战（2026-10-27）：原来「竞技对战」那一栏，改成大型活动展厅。竞技对战搬到星际探索 · 太空竞技场 ---------- */
  function renderHolo() {   // 活动没开放（还没解锁 / 已结束）时才会停在这一页；开放时直接进全息作战场地
    var el = $('pg-holo'); if (!el || !acc) return;
    var live = mmLive(), f7 = prog('flora7').done;
    el.innerHTML = '<article class="holo-card' + (live ? ' live' : ' ended') + '"><span class="tape l"></span><span class="tape r"></span><span class="chip log-tag">' + (live ? '进行中' : Date.now() < MM.start ? '即将开始' : '已结束') + '</span>' +
      '<div class="holo-art"><img src="' + (CHARS.mm || '') + '" alt=""></div><div class="holo-txt"><h3>明明教官的试炼</h3>' +
      '' +
      (live ? '<p class="hint">活动' + mmLeftText() + ' · ' + (f7 ? '先完成古城防卫部的活动任务「明明教官的试炼」' : '读完主线第十一段后参加') + '</p>' : '<p class="hint">活动已经结束了，下一次大型活动敬请期待。</p>') +
      '<div class="soc-foot">' + (live && f7 ? '<button type="button" class="btn primary" data-mmlog="task">去古城防卫部</button>' : (acc.mm ? '<button type="button" class="btn" data-mmlog="gacha">代币抽奖</button>' : '')) + '</div></div></article>';
  }
  $('pg-holo').addEventListener('click', function (e) {
    var ml = e.target.closest('[data-mmlog]'); if (ml) { var mk = ml.dataset.mmlog; if (mk === 'task') { ex.planet = 'jingchu'; go('explore'); teleport('襄阳'); return; } ex.mmFrom = 'holo'; ex.view = mk === 'gacha' ? 'mmGacha' : 'mmArena'; go('explore'); renderExplore(); return; }
    if (e.target.closest('[data-gosarena]')) { goContest(); return; }
  });
  $('arena-back').addEventListener('click', function () { ex.planet = 'jingchu'; ex.view = 'sites'; go('explore'); });
  $('pg-arena').addEventListener('click', function (e) {
    var arrow = e.target.closest('#arena-home [data-ship-step]');
    if (arrow && !arrow.disabled) {
      var step = +arrow.dataset.shipStep;
      if (step === -1 || step === 1) teleport(adjacentDeck('孝感', step), step);
    }
  });
  function mmLogHTML() {
    if (!acc || !prog('flora7').done || !mmLive()) return '';
    var open = prog('mmTrial').done;
    return '<article class="log-card wide mm-card"><span class="tape l"></span><span class="tape r"></span><span class="chip log-tag">限时活动</span><h3>明明教官的试炼</h3>' +
      '' +
      '<p class="hint">活动' + mmLeftText() + (open ? ' · 明明代币 ' + fmt(acc.items.mmTok || 0) : ' · 先完成古城防卫部的活动任务「明明教官的试炼」') + '</p>' +
      '<div class="soc-foot">' + (open ? '<button type="button" class="btn" data-mmlog="gacha">代币抽奖</button><button type="button" class="btn primary" data-mmlog="arena">传送到全息作战场地</button>' : '<button type="button" class="btn primary" data-mmlog="task">去古城防卫部</button>') + '</div></article>';
  }
  // 所有商城使用同一份详情报价，确认前重新读取余额和限额
  function shopOffer(kind, key, selection) {
    if (!ready()) return null;
    selection = selection || {};
    var I = acc.items || {}, D = TX.D, offer = {limit:1,costs:[],choices:[]}, op, args = {}, k = key;
    function pay(k, unit, have, label, steps) { offer.costs.push({key:k,unit:unit,have:Math.max(0,have || 0),label:label || itemName(k),steps:steps}); }
    function energy(price, steps) { pay('energy',price,acc.energy,'能量',steps); }
    function item(k) { var x = ITEMS[k] || USE_ITEMS[k] || MATS[k] || CROPS[k] || SHOP_X[k], info = itemInfo(k); offer.name = itemName(k); offer.icon = H.itemIcon(k); offer.desc = info ? info.use : x && x.d || ''; offer.owned = I[k] || 0; offer.give = {}; offer.give[k] = 1; }
    function choice(id,label,list,value) { offer.choices.push({id:id,label:label,values:list,value:value}); }
    if (kind === 'shop') { if (D.SHOP.indexOf(k)<0) return null; item(k); var x = goods(k); energy(x.price); offer.limit=D.SHOP_MAX; op='shop'; args.k=k; }
    else if (kind === 'wardrobe') {
      var product = WARDROBE.offer(k);
      if (!product) return null;
      if (product.scene) {
        var place = EARTH_PLACES[ex.earthPlace];
        var scene = place && place.scenes[ex.earthScene];
        if (ex.view !== 'earthPlace' || ex.earthMiniMap || !scene || scene[0] !== product.scene) return null;
      }
      var owned = WARDROBE.shopOwned(acc, product), ended = !WARDROBE.onSale(product, Date.now());
      offer.name = product.name; offer.icon = wardrobeShopIcon(product); offer.owned = owned ? 1 : 0;
      if (product.parts) {
        offer.unit = '套';
        offer.desc = '套装包含' + product.parts.map(function (part) { return '「' + part.name + '」'; }).join('、') + '。购入后可在「储存 → 玩家装扮」分别穿戴。';
      } else {
        offer.unit = product.unit || (product.slot === 'top' ? '件' : '个');
        offer.desc = '购入后可在「储存 → 玩家装扮 → ' + WARDROBE.SLOTS[product.slot] + '」穿戴。';
        if (product.scene) offer.desc = '海岛街区 Supermercado 售卖的蓝花衬衫。' + offer.desc;
      }
      offer.note = '每个账号限购 1 ' + offer.unit;
      if (product.saleEnd) offer.note += '，售至北京时间 ' + new Date(product.saleEnd - 60000).toLocaleString('zh-CN', {
        timeZone:'Asia/Shanghai', year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hour12:false
      });
      offer.note += '。';
      offer.limit = owned || ended ? 0 : 1;
      offer.reason = owned ? '已拥有' + offer.name : ended ? '限时售卖已结束' : itemName(product.coin) + '不足';
      if (product.coin === 'energy') energy(product.price);
      else pay(product.coin, product.price, I[product.coin]);
      op = 'wardrobe'; args = {a:'buy', k:k};
      if (product.scene) args.scene = product.scene;
    }
    else if (kind === 'token') { var x=D.TOKEN_SHOP.find(function(x){return x.k===k;});if(!x)return null;item(k);pay('tokens',x.price,tokens(),'竞技代币');offer.limit=D.TOKEN_MAX;op='token';args.k=k; }
    else if (kind === 'tower') { var x=D.TW_SHOP[+k];if(!x)return null;item(x.k);pay('twTok',x.cost,twRec().tok,'先驱代币');if(x.death)pay('deathTok',x.death,I.deathTok);offer.limit=D.TOWER_MAX;op='tower';args.i=+k; }
    else if (kind === 'highland') { var x=HIGHLAND.SHOP.find(function(x){return x.id===k;});if(!x)return null;item(x.k);offer.give[x.k]=x.count||1;if(x.count){offer.unit='份';offer.note='每份'+x.count+'个，1个高地的认可兑换'+x.count+'个'+itemName(x.k);}Object.keys(x.costs).forEach(function(c){pay(c,x.costs[c],I[c]);});offer.limit=HIGHLAND.open(acc)?999:0;op='highland';args={a:'buy',id:k}; }
    else if (kind === 'christmas') {
      var x = CHRISTMAS.SHOP.find(function (s) { return s.id === k; });
      if (!x) return null;
      if (x.room) {
        offer.name = D.BASE_ROOMS[x.k].n; offer.icon = '<img src="' + BASE_UI[x.k].img + '" alt="">';
        offer.desc = '圣诞活动限定基地房型，兑换后可在编辑基地中切换';
        offer.owned = roomOwned(x.k) ? 1 : 0; offer.reason = offer.owned ? '已拥有此房型' : '';
      } else if (x.deco) {
        offer.name = D.BASE_DECO[x.k].n; offer.icon = '<img src="' + DECO_IMG[x.k] + '" alt="">';
        offer.desc = (D.BASE_DECO[x.k].desc || '圣诞节限定地板家具。') + '兑换后可在基地编辑中摆放。';
        offer.owned = decoOwn(x.k);
      } else {
        item(x.k);
        if (x.count) {
          offer.name += ' ×' + fmt(x.count);
          offer.unit = '份';
          offer.desc = '每份消耗 ' + fmt(x.price) + ' 个' + itemName(x.coin) + '。';
          offer.give[x.k] = x.count;
          if (x.k === 'energy') offer.owned = acc.energy || 0;
        }
      }
      pay(x.coin, x.price, I[x.coin]);
      offer.limit = x.room ? (offer.owned ? 0 : 1) : 999; op = 'christmas'; args = { a:'buy', id:k };
    }
    else if (kind === 'hotpotRewards') {
      var price = HOTPOT.SHOP[k], deco = D.BASE_DECO[k];
      if (typeof price !== 'number' || !deco) return null;
      offer.name = deco.n; offer.icon = '<img src="' + DECO_IMG[k] + '" alt="">';
      offer.desc = deco.desc; offer.note = '兑换后可在编辑基地中摆放。'; offer.owned = decoOwn(k);
      pay('hotpotApproval', price, I.hotpotApproval); offer.limit = HOTPOT.SHOP_MAX;
      op = 'hotpot'; args = { a:'redeem', k:k };
    }
    else if (kind === 'seed') {
      op = 'seedShop'; args.k = k;
      if (k === 'fertilizer') {
        item(k); offer.give[k] = GROW.FERTILIZER.size; offer.unit = '份';
        offer.note = '每份 ' + GROW.FERTILIZER.size + ' 个。'; energy(GROW.FERTILIZER.price);
      } else {
        if (GROW.SEED_SHOP.indexOf(k) < 0) return null;
        item(k); offer.desc = SEEDS[k].d; offer.limit = GROW.SEED_SHOP_MAX; energy(GROW.SEED_PRICE);
      }
    }
    else if (kind === 'seedSell') {
      if (GROW.FARM_BUYBACK.indexOf(k) < 0) return null;
      item(k); offer.desc = '每个收购价 ' + GROW.FARM_BUYBACK_PRICE + ' 能量。'; offer.give = { energy:GROW.FARM_BUYBACK_PRICE };
      offer.limit = I[k] || 0; offer.sell = true; offer.reason = '没有可出售的作物。';
      pay(k, 1, I[k]); op = 'seedShop'; args = { a:'sell', k:k };
    }
    else if (kind === 'forge') {
      var x = forgeOf(k); if (!x) return null;
      item(Object.keys(x.out)[0]); offer.name = forgeOutText(x, 1); offer.give = x.out; offer.unit = '份';
      var F = GROW.forgeState(acc), speed = GROW.forgeNextRanks(acc, Date.now()).speed;
      offer.limit = F.jobs.length < GROW.FORGE_QUEUE_MAX ? FORGE_Q : 0;
      offer.reason = offer.limit ? '材料不足' : '冶炼队列已满，请先收获或取消一批。';
      offer.delay = function (n) { return farmTimeText(GROW.forgeDuration(x.sec * n * 1000, speed)); };
      offer.note = '提交时扣除材料，依次开炉。完成后可在冶炼房收获。';
      Object.keys(x.need).forEach(function (m) { pay(m, x.need[m], I[m]); });
      op = 'forge'; args = { a:'queue', id:k, after:F.seq };
    }
    else if (kind === 'gx') {
      var from=GX_SRC.indexOf(selection.from)>=0?selection.from:gxState().from;
      var to=GX_KEYS.indexOf(selection.to)>=0&&selection.to!==from?selection.to:GX_KEYS.filter(function(x){return x!==from;})[0];
      item(to);offer.name='特产互换';offer.desc='每'+GX_IN+'个'+itemName(from)+'兑换'+gxOut(from)+'个'+itemName(to);offer.give[to]=gxOut(from);offer.limit=FORGE_Q;pay(from,GX_IN,I[from]);op='gx';args={from:from,to:to};
      choice('from','拿出',GX_SRC.map(function(x){return {k:x,n:itemName(x)};}),from);choice('to','换成',GX_KEYS.filter(function(x){return x!==from;}).map(function(x){return {k:x,n:itemName(x)};}),to);
    }
    else if (kind === 'summon') {
      var x=SUMMON.shop(Date.now()).find(function(x){return x.k===k;}),B=SUMMON.banner(Date.now());if(!x)return null;
      var ins=B.ins.indexOf(selection.ins)>=0?selection.ins:B.ins.indexOf(ex.sumIns)>=0?ex.sumIns:B.ins[0], out=x.item||(k==='core'?'g_core':k==='leaf'?B.leaf:ins);
      item(out);offer.limit=Math.min(99,x.month?Math.max(0,x.month-SUMMON.boughtM(acc,k,Date.now())):99);pay('sumTok',x.price,I.sumTok);offer.give=x.give(B,ins);
      if(k==='ins'){offer.name='限定刻印 · '+SUMMON.INS[ins].name;offer.desc=SUMMON.insDesc(ins);choice('ins','选择刻印',B.ins.map(function(v){return {k:v,n:SUMMON.INS[v].name};}),ins);}
      if(x.month)offer.note='本月剩余 '+offer.limit+' 次';op='sumShop';args={k:k,ins:ins};
    }
    else if (kind === 'base') { var q=k.split('|'),type=q[0],id=q[1];if(type==='room'){var x=D.BASE_ROOMS[id];if(!x)return null;offer.name=x.n;offer.icon='<img src="'+BASE_UI[id].img+'" alt="">';offer.desc='基地房型，拥有后可在编辑基地中切换。'+baseRoomSource(id);offer.owned=roomOwned(id)?1:0;offer.limit=roomOwned(id)||!x.price||x.noShop?0:1;offer.reason=roomOwned(id)?'已拥有此房型':baseRoomSource(id);if(x.price&&!x.noShop)energy(x.price);}else{var x=D.BASE_DECO[id];if(!x||x.noShop)return null;offer.name=x.n;offer.icon='<img src="'+DECO_IMG[id]+'" alt="">';offer.desc=(x.layer==='wall'?'墙壁摆件':'地板摆件')+'，在编辑基地中摆放'+(x.desc?'。'+x.desc:'');offer.owned=decoOwn(id);offer.limit=20;energy(x.price);}op='baseBuy';args={t:type,k:id}; }
    else if (kind === 'tea') {
      if (k !== 'cap') return null;
      var steps = D.CAP_PRICE.slice(Math.min(4, (acc.home && acc.home.cap) || 0));
      op = 'tea'; args.k = k;
      offer.name = '基地精灵容量 +1'; offer.icon = '<span class="shop-symbol">＋</span>';
      offer.desc = '增加可同时展示的精灵数量，价格逐次递增';
      offer.limit = steps.length; offer.owned = homeMax(); energy(0, steps);
    }
    else if (kind === 'spa') { op='spa';args.k=k;offer.icon='<span class="shop-symbol">'+(k==='juice'?'🍊':'♨')+'</span>';if(k==='juice'){offer.name='经验翻倍橘子汁';offer.desc='每杯增加'+D.SPA_JUICE.min+'分钟温泉经验翻倍时长，可叠加';offer.limit=99;energy(D.SPA_JUICE.price);}else{var e=(acc.spa&&acc.spa.extra)||0,steps=[];for(var i=e;i<D.SPA_EXTRA_MAX;i++)steps.push(TX.spaSlotPrice(i));offer.name='泡温泉精灵栏位 +1';offer.desc='扩建温泉栏位，价格逐次递增';offer.limit=steps.length;energy(0,steps);} }
    else if (kind === 'spaBgm') { var x=SPA_BGM.find(function(x){return x.k===k;});if(!x)return null;offer.name=HSTRACK(k);offer.icon='<span class="shop-symbol">♪</span>';offer.desc='解锁后可在温泉中播放';offer.limit=spaBgmOwn(k)?0:1;energy(x.price);op='spa';args={k:'bgm',m:k}; }
    else if (kind === 'endless') { var R=EN.run(acc),P=R&&R.pend,x=P&&P.t==='shop'&&P.list[+k];if(!x)return null;var it=EN.IT[x.k];offer.name=x.k==='heal'?'补给':it.n;offer.icon=x.k==='heal'?'<span class="shop-symbol">❤</span>':H.itemIcon(x.k);offer.desc=x.k==='heal'?'全员恢复'+Math.round(x.n*100)+'%最大体力':it.d;offer.limit=x.sold||it&&it.kind==='abil'&&R.abil.indexOf(x.k)>=0?0:1;offer.reason=x.sold?'已售出':'';pay('enGem',x.price,R.gems,'无尽宝石');op='enBuy';args.i=+k; }
    else if (kind === 'ore') { var p=D.MINE_PRICE[k];if(!p)return null;offer.name='能量 ×'+p;offer.icon=H.itemIcon(k);offer.desc='每块'+itemName(k)+'兑换'+p+'能量';offer.limit=Math.max(0,Math.floor((D.MINE_CAP-mineRec().ex)/p));offer.note='今日最多还能换 '+offer.limit+' 块矿石';pay(k,1,I[k]);op='ore';args.k=k; }
    else return null;
    offer.buy=function(n,ok,fail){txRun(op,Object.assign({},args,{n:n}),ok,fail);};
    offer.after=function(){
      renderRes();
      if(kind==='highland')HSHIGHLAND.refresh();
      else if(kind==='christmas')HSCHRISTMAS.refreshShop();
      else if(kind==='hotpotRewards')HSHOTPot.refreshRewards();
      else if(kind==='token'){var d=$('tkshop');if(d)d.querySelector('.tkshop').innerHTML=tokenShopHTML();}
      else if(kind==='seed'||kind==='seedSell')seedShopRefresh();
      else if(kind==='forge') { forgeTick(true); navDots(); }
      else if(kind==='gx') { ex.gxFrom=args.from; ex.gxTo=args.to; }
      else if(kind==='tower')renderExplore();
      else if(kind==='summon'){if(args.ins)ex.sumIns=args.ins;renderSummon();}
      else if(kind==='base')baseShopRefresh();
      else if(kind==='tea')renderTeaShop();
      else if(kind==='spa'||kind==='spaBgm'){renderSpa();if($('spa-room'))openSpaRoom();}
      else if(kind==='endless')renderEndless();
      else if(kind==='shop'){renderShop();renderRename();}
      else if(kind==='wardrobe' && !args.scene)renderShop();
      else if(kind==='ore')exchangeOre();
    };
    return offer;
  }
  /* ---------- 商城：荆门 · 物资仓储 ---------- */
  var shopQty = {};
  // 不在战斗里用的商品
  var SHOP_X = { nameTag: { name: '命名牌', price: TX.D.NAME_TAG_PRICE, d: GROW.USE_ITEMS.nameTag.d }, rename: { name: '改名卡', price: TX.D.RENAME_PRICE, d: '使用后可以修改做题家名字（最多 ' + NAME_MAX + ' 个字）。兑换后点右上角的名字，在菜单里使用。' } };
  function goods(k) { return ITEMS[k] || SHOP_X[k]; }
  function wardrobeShopIcon(item) { return '<img class="it-ic" src="images/wardrobe/icon-' + item.icon + '.webp" alt="">'; }
  function renderShop() {
    var limited = WARDROBE.limitedShop(Date.now());
    var groups = [['玩家装扮', WARDROBE.STANDARD.map(function (item) { return item.id; })], ['捕捉装置', ['cap1']], ['其他', ['rename', 'nameTag']]];
    if (limited.length) groups.unshift(['限时装扮', limited.map(function (item) { return item.id; })]);
    renderTradePage('荆门 · 物资仓储', '<button type="button" class="btn ghost" id="ex-area">‹ 返回荆门</button>',
      tradeStock(groups, function (k) {
        var product = WARDROBE.offer(k);
        if (!product) return tradeTile(k, shopTileAction('shop', k), fmt(goods(k).price) + ' 能量');
        return '<button type="button" class="ib-it" ' + shopTileAction('wardrobe', k) + ' aria-haspopup="dialog">' +
          '<span class="ib-ic">' + wardrobeShopIcon(product) + '</span><b>' + product.name + '</b><small>' +
          (WARDROBE.shopOwned(acc, product) ? '已购买' : fmt(product.price) + ' ' + itemName(product.coin)) + '</small></button>';
      }, true));
  }

  /* ---------- 精灵保育仓：神农架 · 精灵保育区 ----------
   * 3 个孵化槽，放入精元后开始计时（MATS[k].hatch.min 分钟），时间到了点「孵化」得到精灵。存档 acc.nursery = { slots: [{ k, t } | null ×3] } */
  var NURSERY_N = 3;
  function nursery() {
    if (!acc.nursery || !Array.isArray(acc.nursery.slots)) acc.nursery = { slots: [] };
    while (acc.nursery.slots.length < NURSERY_N) acc.nursery.slots.push(null);
    acc.nursery.slots = acc.nursery.slots.slice(0, NURSERY_N).map(function (x) { return x && MATS[x.k] && MATS[x.k].hatch ? x : null; });
    return acc.nursery;
  }
  function hatchLeft(x) { return GROW.hatchLeft(acc, x, Date.now()); }
  /* ---------- 温泉疗养（荆楚号 · 咸宁 · 温泉生活区）----------
   * 带 2 只精灵泡温泉：只要游戏开着（在线），它们就一直涨经验，离线不算。
   * 效率：每只每小时 120 + 等级 × 24 点（茶室展示是 30 + 等级 × 6，离线经验是每分钟 6 点进经验背包）。数额暂定
   * 存档 acc.spa = { u: [精灵编号或 null, ...], got: { 编号: 累计获得 } }；SPA.last 只在内存里，所以关掉游戏期间不会算经验 */
  /* 2026-10-18 温泉大更新：
   *   - 温泉大厅（背景 spa_hall）：在水里放精灵（下方有一层水面，精灵在水面上自由浮动），点「开始泡温泉」才开始计时、涨经验。
   *   - 泡温泉期间必须留在温泉页面：离开时弹窗确认，离开后这次就结束了，下次要重新开始。
   *   - 经验是以前的 4 倍：每只每小时 (120 + 等级 × 24) × 4；喝了「经验翻倍橘子汁」期间再 ×2。
   *   - 休息室（背景 spa_lounge）：用能量买东西：经验翻倍橘子汁、泡温泉精灵栏位 +1（价格 3000 起，每次 ×3）。
   * 存档 acc.spa = { u: [精灵编号或 null…], got: { 编号: 累计 }, extra: 已买的栏位, juice: 橘子汁效果到期时间 } */
  var SPA_BASE = 2, SPA_EXTRA_MAX = TX.D.SPA_EXTRA_MAX, SPA_TICK = 2000, SPA_GAP = 30000, SPA_JUICE = TX.D.SPA_JUICE;   // 价格在 js/engine/tx.js
  var SPA = { on: false, t0: 0, last: 0, carry: {}, sess: {}, total: 0 };
  // 温泉音乐：默认 spa；GrassTalk、Memory 在休息室用能量解锁
  var SPA_BGM = TX.D.SPA_BGM;
  function spaBgmOwn(k) { return k === 'spa' || !!(acc && acc.spa && acc.spa.bgmOwn && acc.spa.bgmOwn[k]); }
  function spaBgm() { var k = acc && acc.spa && acc.spa.bgm; return k && spaBgmOwn(k) ? k : 'spa'; }
  function spaOpen() { return !!(acc && prog('spa').done); }
  function spaN() { return SPA_BASE + Math.min(SPA_EXTRA_MAX, (acc.spa && acc.spa.extra) || 0); }
  function spaSlotPrice() { return TX.spaSlotPrice(acc.spa && acc.spa.extra); }
  function spa() { if (!acc.spa || !Array.isArray(acc.spa.u)) acc.spa = { u: [], got: {} }; var n = spaN(); while (acc.spa.u.length < n) acc.spa.u.push(null); acc.spa.u = acc.spa.u.slice(0, n).map(function (u) { return u != null && mon(u) ? u : null; }); if (!acc.spa.got) acc.spa.got = {}; return acc.spa; }
  function juiceOn() { return !!(acc.spa && acc.spa.juice > Date.now()); }
  function spaRate(m) { return (120 + m.lv * 24) * 4 * (juiceOn() ? 2 : 1); }
  function spaMons() { return spa().u.map(mon).filter(Boolean); }
  function inTea(u) { return !!(acc.home && Array.isArray(acc.home.mons) && acc.home.mons.some(function (x) { return (typeof x === 'number' ? x : x.u) === u; })); }
  function spaSummary() { var L = spaMons(); return L.length ? L.map(function (m) { return form(m).name; }).join('、') + ' 在温泉里' : '带精灵一起泡温泉'; }
  function spaPut(i, u) {
    var S = spa(); if (!(i >= 0 && i < spaN())) return;
    if (u != null) {
      var m = mon(u); if (!m) return;
      if (inTea(u)) { toast('它正在茶室里展示，先从茶室收回来吧。'); return; }
      if (GROW.inFarm(acc, u)) { toast('它正在种植园展示，请先从种植园收回。'); return; }
      if (GROW.inNursery(acc, u)) { toast('它正在保育仓工作。'); return; }
      if (GROW.inForge(acc, u)) { toast('它正在冶炼房工作。'); return; }
      var j = S.u.indexOf(u); if (j >= 0) S.u[j] = null;
      S.u[i] = u;
    } else S.u[i] = null;
    ex.spaPick = null; save(); renderSpa();
  }
  function spaStart() {
    if (!spaMons().length) { toast('先放一只精灵进温泉吧。'); return; }
    txRun('spaRun', { a: 'start' }, function () {   // 走交易（grow.js）：经验由服务器按时间算
      SPA.on = true; SPA.t0 = Date.now(); SPA.last = Date.now(); SPA.carry = {}; SPA.sess = {}; SPA.total = 0; SPA.sent = Date.now();
      renderSpa(); toast('开始泡温泉了！留在这个页面，精灵们就会一直涨经验。');
    });
  }
  function spaEnd(quiet) {
    if (!SPA.on) return;
    var min = Math.floor((Date.now() - SPA.t0) / 60000);
    SPA.on = false;
    var fin = function (r) { if (r) spaGot(r); if (!quiet) toast('这次泡了 ' + durText(min) + '，精灵们一共获得了 ' + fmt(SPA.total) + ' 点经验。'); };
    txRun('spaRun', { a: 'end' }, fin, function () { fin(null); });
  }
  // 服务器结算的温泉经验：记到这次的统计里，升级的提示一下
  function spaGot(r) {
    var msgs = [];
    (r.gains || []).forEach(function (g) { SPA.sess[g.u] = (SPA.sess[g.u] || 0) + g.amt; if (g.lv1 > g.lv0) msgs.push(g.name1 + ' 升到了 LV' + g.lv1 + '！'); });
    SPA.total += r.total || 0;
    if (r.ms) { var m1 = spaMinTotal(), m0 = Math.floor((((acc.spa && acc.spa.ms) || 0) - r.ms) / 60000); if (m1 !== m0 && [120, 600, 3000].some(function (x) { return m0 < x && m1 >= x; })) checkTitles(); }
    if (msgs.length) { toast('温泉疗养：' + msgs.join(' ')); if (page === 'explore' && ex.view === 'spa') renderSpa(); return; }
    spaHud();
  }
  // 离开温泉的确认弹窗：留下就什么都不变；离开就结束这次泡温泉，再执行原本要做的事
  function spaLeaveAsk(go_) {
    var old = $('spa-leave'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'spa-leave';
    d.innerHTML = '<div class="soc-box" role="dialog" aria-modal="true" aria-label="离开温泉"><h2>真的要离开吗？</h2><p>精灵们正泡得舒服呢。离开之后就不能继续获得经验了，下次要重新开始泡温泉。</p>' +
      '<p class="hint">这次已经泡了 ' + durText(Math.floor((Date.now() - SPA.t0) / 60000)) + '，获得经验 ' + fmt(SPA.total) + '。</p>' +
      '<div class="soc-foot"><button type="button" class="btn" data-spastay="1">再泡一会儿</button><button type="button" class="btn primary" data-spago="1">离开</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-spago]')) { d.remove(); spaEnd(); go_(); return; }
      if (e.target === d || e.target.closest('[data-spastay]')) d.remove();
    });
  }
  window.addEventListener('beforeunload', function (e) { if (SPA.on) { e.preventDefault(); e.returnValue = ''; } });
  // 每 2 秒结算一次；只有在温泉页面里、并且已经「开始泡温泉」才算。两次结算间隔太久（电脑睡眠）就不算这段
  function spaTick() {   // 每 15 秒让服务器结算一次（只有在温泉页面里、并且已经「开始泡温泉」才报）
    if (!SPA.on || !ready() || !spaOpen()) return;
    if (!(page === 'explore' && ex.view === 'spa')) return;
    if (Date.now() - (SPA.sent || 0) < 15000) return;
    SPA.sent = Date.now();
    txRun('spaRun', { a: 'tick' }, function (r) { spaGot(r); }, function () {});
  }
  setInterval(spaTick, SPA_TICK);
  setInterval(function () { if (SPA.on && page === 'explore' && ex.view === 'spa') spaHud(); }, 1000);
  function hms(ms) { var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s2 = t % 60; return (h ? h + ':' : '') + (m < 10 && h ? '0' : '') + m + ':' + (s2 < 10 ? '0' : '') + s2; }
  // 只刷新计时、经验数字和经验条，不重画整个页面（精灵浮动的动画不会被打断）
  function spaHud() {
    var t = $('spa-time'); if (!t) return;
    t.textContent = hms(Date.now() - SPA.t0);
    var g = $('spa-gain'); if (g) g.textContent = '+' + fmt(SPA.total);
    var jt = $('spa-juice'); if (jt) jt.textContent = juiceOn() ? '经验翻倍中 · 还剩 ' + hms(acc.spa.juice - Date.now()) : '';
    spaMons().forEach(function (m) {
      var el = document.querySelector('[data-spabar="' + m.u + '"]'); if (!el) return;
      var maxed = atCap(m), need = maxed ? 0 : expAt(m.lv + 1) - m.exp, span = maxed ? 1 : expAt(m.lv + 1) - expAt(m.lv);
      el.querySelector('i').style.width = (maxed ? 100 : Math.min(100, (span - need) / span * 100)) + '%';
      var gl = document.querySelector('[data-spagain="' + m.u + '"]'); if (gl) gl.textContent = '+' + fmt(SPA.sess[m.u] || 0);
    });
  }
  // 精灵在水面上的位置：分在左右两边，中间留给泡温泉的主角（单数号在左、双数号在右，各自均匀排开）
  function spaHx(i, n) {
    var left = i % 2 === 0, k = Math.floor(i / 2), cnt = left ? Math.ceil(n / 2) : Math.floor(n / 2);
    var a = left ? 7 : 66, b = left ? 34 : 93;
    return +(cnt > 1 ? a + k * (b - a) / (cnt - 1) : (a + b) / 2).toFixed(1);
  }
  function renderSpa() {
    var S = spa(), pick = ex.spaPick, L = spaMons(), on = SPA.on;
    // 水面上浮着的精灵：位置按栏位分开，每只的漂浮节奏不一样
    var floats = S.u.map(function (u, i) {
      var m = mon(u); if (!m) return '';
      var f = form(m), x = 12 + (i * 76 / Math.max(1, S.u.length - 1 || 1)) % 80;
      var hx = spaHx(i, S.u.length);
      return '<div class="spa-float" data-csid="' + m.sid + '" data-cst="' + (f.stage || 0) + '" data-cctx="spa" data-hx="' + hx + '" style="left:' + hx + '%;animation-delay:-' + (i * 1.7) + 's"><img src="' + f.img + '" alt="' + esc(f.name) + '"><span>' + esc(f.name) + '</span></div>';
    }).join('');
    var hud = on ? '<div class="spa-hud"><div><small>已泡时长</small><b id="spa-time">' + hms(Date.now() - SPA.t0) + '</b></div><div class="spa-hud-g"><small>本次获得经验</small><b id="spa-gain">+' + fmt(SPA.total) + '</b></div><em id="spa-juice">' + (juiceOn() ? '经验翻倍中 · 还剩 ' + hms(acc.spa.juice - Date.now()) : '') + '</em></div>' : '';
    var cards = S.u.map(function (u, i) {
      var m = mon(u);
      if (!m) return '<button type="button" class="spa-card empty' + (pick === i ? ' on' : '') + '" data-spaslot="' + i + '"><b>＋</b><span>' + (i + 1) + ' 号位 · 放一只精灵</span></button>';
      var f = form(m), maxed = atCap(m), need = maxed ? 0 : expAt(m.lv + 1) - m.exp, span = maxed ? 1 : expAt(m.lv + 1) - expAt(m.lv);
      return '<div class="spa-card"><img src="' + f.img + '" alt=""><div class="spa-ct"><b>' + esc(f.name) + ' <span class="lvbig">LV' + m.lv + '</span></b>' +
        '<div class="exp-bar" data-spabar="' + m.u + '"><i style="width:' + (maxed ? 100 : Math.min(100, (span - need) / span * 100)) + '%"></i></div>' +
        '<small>' + (maxed ? '已到等级上限' : '每小时 +' + fmt(spaRate(m))) + (on ? ' · 本次 <b class="spa-g" data-spagain="' + m.u + '">+' + fmt(SPA.sess[m.u] || 0) + '</b>' : '') + '</small>' +
        '<span class="spa-acts"><button type="button" class="btn ghost" data-spaslot="' + i + '">换一只</button><button type="button" class="btn ghost" data-spaout="' + i + '">起身</button></span></div></div>';
    }).join('');
    var list = '';
    if (pick != null) {
      var A = acc.mons.slice().sort(function (a, b) { return b.lv - a.lv; });
      list = '<div class="spa-pick"><h4>选一只精灵放进 ' + (pick + 1) + ' 号位 <span class="hint">茶室里展示中的精灵要先收回</span></h4><div class="spa-list">' + A.map(function (m) {
        var f = form(m), inS = S.u.indexOf(m.u) >= 0, tea = inTea(m.u), garden = GROW.inFarm(acc, m.u), nursery = GROW.inNursery(acc, m.u), forge = GROW.inForge(acc, m.u);
        return '<button type="button" class="spa-it' + (inS ? ' on' : '') + '" data-spain="' + m.u + '"' + (tea || garden || nursery || forge ? ' disabled' : '') + '><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><small>LV' + m.lv + (tea ? ' · 茶室展示中' : garden ? ' · 种植园展示中' : nursery ? ' · 保育仓' : forge ? ' · 冶炼房' : inS ? ' · 泡着呢' : ' · 每小时 +' + fmt(spaRate(m))) + '</small></button>';
      }).join('') + '</div></div>';
    }
    $('pg-explore').innerHTML = '<section class="ship-interior ship-spa-page"><div class="crumb"><button type="button" class="btn ghost" id="spa-back">‹ 返回温泉生活区</button><b>咸宁 · 温泉大厅</b></div>' +
      '<div class="spa-hall' + (on ? ' soaking' : '') + '" style="background-image:url(images/backgrounds/spa_hall.jpg?v=2)">' + hud +
        '<div class="spa-steam" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
        '<div class="spa-pool"><div class="spa-wave" aria-hidden="true"></div>' + floats +
        (on ? '<img class="spa-player" src="images/characters/spa_' + gender() + '.webp" alt="' + esc(acc.name) + '">' : '') + '</div></div>' +
      '<div class="ship-spa-controls"><div class="spa-ctl">' + (on ? '<button type="button" class="btn" data-spaend="1">起身离开</button>' : '<button type="button" class="btn primary big" data-spastart="1"' + (L.length ? '' : ' disabled') + '>开始泡温泉</button>') +
        '<button type="button" class="btn" data-sparoom="1">去休息室</button><span class="hint">泡温泉的精灵会持续获得经验，等级越高涨得越快，直接加给精灵，不占每日战斗经验上限。' + (juiceOn() ? '<b class="red">经验翻倍橘子汁生效中！</b>' : '') + '</span></div>' +
      '<div class="spa-cards">' + cards + '</div>' + list + '</div></section>';
  }
  // 休息室：在温泉页面里打开的面板（不算离开温泉），用能量买东西
  function openSpaRoom() {
    var old = $('spa-room'); if (old) old.remove();
    var price = spaSlotPrice();
    var d = document.createElement('div'); d.className = 'soc-dlg spa-room-dlg'; d.id = 'spa-room';
    d.innerHTML = '<div class="soc-box spa-room" role="dialog" aria-modal="true" aria-label="温泉休息室" style="background-image:linear-gradient(rgba(20,16,10,.35),rgba(20,16,10,.7)),url(images/backgrounds/spa_lounge.jpg)">' +
      '<h2>温泉休息室</h2><p class="spa-rm-sub">能量 <b>' + fmt(acc.energy || 0) + '</b></p><div class="spa-goods">' +
      '<article class="spa-good"><b>经验翻倍橘子汁</b><p>冰镇的橘子汁。喝下后 ' + SPA_JUICE.min + ' 分钟内，温泉经验翻倍（可以叠加时长）。</p>' + (juiceOn() ? '<p class="hint">生效中，还剩 ' + hms(acc.spa.juice - Date.now()) + '</p>' : '') +
        '<button type="button" class="btn primary" data-spabuy="juice"' + ((acc.energy || 0) >= SPA_JUICE.price ? '' : ' disabled') + '>' + fmt(SPA_JUICE.price) + ' 能量 · 来一杯</button></article>' +
      '<article class="spa-good"><b>泡温泉精灵栏位 +1</b><p>现在 ' + spaN() + ' 个栏位，最多 ' + (SPA_BASE + SPA_EXTRA_MAX) + ' 个。每次扩建的价格是上一次的 3 倍。</p>' +
        (price ? '<button type="button" class="btn primary" data-spabuy="slot"' + ((acc.energy || 0) >= price ? '' : ' disabled') + '>' + fmt(price) + ' 能量 · 扩建</button>' : '<button type="button" class="btn" data-spabuy="slot" disabled>已经扩建到最多了</button>') + '</article>' +
      '<article class="spa-good"><b>温泉音乐</b><p>选一首在温泉里放的曲子。</p><div class="spa-bgms">' + SPA_BGM.map(function (x) {
        var own = spaBgmOwn(x.k), cur = spaBgm() === x.k;
        return own ? '<button type="button" class="btn' + (cur ? ' primary' : '') + '" data-spabgm="' + x.k + '">' + (cur ? '♪ ' : '') + HSTRACK(x.k) + (cur ? ' · 播放中' : '') + '</button>'
          : '<button type="button" class="btn" data-spabgmbuy="' + x.k + '"' + ((acc.energy || 0) >= x.price ? '' : ' disabled') + '>🔒 ' + HSTRACK(x.k) + ' · ' + fmt(x.price) + ' 能量解锁</button>';
      }).join('') + '</div></article>' +
      '</div><div class="soc-foot"><button type="button" class="btn" data-spax="1">回到温泉</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var bg = e.target.closest('[data-spabgm]'), bb = e.target.closest('[data-spabgmbuy]');
      if (bg) { acc.spa.bgm = bg.dataset.spabgm; save(); bgmScene(); openSpaRoom(); return; }
      if (bb) { var X = SPA_BGM.filter(function (x) { return x.k === bb.dataset.spabgmbuy; })[0]; if (!X || (acc.energy || 0) < X.price) return; txRun('spa', { k: 'bgm', m: X.k }, function () { renderRes(); bgmScene(); toast('解锁了温泉音乐「' + HSTRACK(X.k) + '」，已经换上。'); if (d.isConnected) openSpaRoom(); }); return; }
      var b = e.target.closest('[data-spabuy]');
      if (b) {
        var k = b.dataset.spabuy;
        var after = function () { renderRes(); renderSpa(); if (d.isConnected) openSpaRoom(); };
        if (k === 'juice') { if ((acc.energy || 0) < SPA_JUICE.price) return; txRun('spa', { k: 'juice' }, function () { toast('咕嘟咕嘟……接下来温泉经验翻倍！'); after(); }); }
        if (k === 'slot') { var pr = spaSlotPrice(); if (!pr || (acc.energy || 0) < pr) return; txRun('spa', { k: 'slot' }, function () { spa(); save(); toast('温泉扩建好了，现在可以泡 ' + spaN() + ' 只精灵。'); after(); }); }
        return;
      }
      if (e.target === d || e.target.closest('[data-spax]')) d.remove();
    });
  }
  /* ---------- 授勋馆（荆楚号 · 黄冈 · 学院部）：展示所有称号和获得方式 ---------- */
  function medalOpen() { return !!(acc && prog('medal').done); }
  function renderMedal() {
    if (!acc.titles) acc.titles = [];
    var has = function (T) { return (acc.titles || []).indexOf(T.id) >= 0; };
    var card = function (T, sub) {
      var own = has(T);
      var rw = titleRw(T);
      return '<div class="md-card' + (own ? ' own' : '') + '"><span class="md-ic" aria-hidden="true">' + (own ? '★' : '☆') + '</span><span class="md-tx"><b>' + T.n + '</b><small>' + T.d + (sub ? ' · ' + sub : '') + '</small><small class="md-rw">经验 ' + fmt(rw.exp) + ' · 能量 ' + fmt(rw.energy) + ' · 功勋 ' + rw.merit + '</small></span><span class="md-st">' + (own ? '已获得' : '未获得') + '</span></div>';
    };
    var grp = function (g) { return TITLES.filter(function (T) { return T.grp === g; }); };
    var sec = function (h, L, note) { var n = L.filter(has).length; return '<section class="md-sec"><h3>' + h + ' <small>' + n + ' / ' + L.length + '</small></h3>' + (note ? '<p class="hint">' + note + '</p>' : '') + '<div class="md-grid">' + L.map(function (T) { return card(T); }).join('') + '</div></section>'; };
    var all = TITLES.length, got = TITLES.filter(has).length;
    if (TITLE_TYPES.indexOf(ex.mdType) < 0) ex.mdType = TITLE_TYPES.reduce(function (b, x) { return typeKinds(x, 0) > typeKinds(b, 0) ? x : b; }, TITLE_TYPES[0]);   // 默认打开精灵种类最多的属性
    var t = ex.mdType, TT = grp('type');
    var tabs = '<div class="md-tabs" role="tablist">' + TITLE_TYPES.map(function (x) {
      var L = TT.filter(function (T) { return T.type === x; }), n = L.filter(has).length;
      return '<button type="button" role="tab" aria-selected="' + (x === t) + '" class="md-tab' + (x === t ? ' on' : '') + '" data-mdtype="' + x + '" style="--tc:' + TYPE_COLOR[x] + '">' + x + '<small>' + n + '/' + L.length + '</small></button>';
    }).join('') + '</div>';
    var rows = TYPE_TIERS.map(function (G) {
      var L = TT.filter(function (T) { return T.type === t && T.tier === G.k; }), cur = L[0].prog();
      return '<div class="md-row"><h4>' + t + '系' + G.n + ' <small>' + (G.lv ? 'LV' + G.lv + ' 以上的' : '') + t + '属性精灵：现在 ' + cur + ' 种</small></h4><div class="md-grid">' + L.map(function (T) { return card(T, has(T) || cur >= T.need ? '' : '还差 ' + (T.need - cur) + ' 种'); }).join('') + '</div></div>';
    }).join('');
    var nT = TT.filter(has).length;
    $('pg-explore').innerHTML = '<div class="crumb"><button type="button" class="btn ghost" id="medal-back">‹ 返回学院部</button><b>黄冈 · 授勋馆</b><span class="hint">已获得 ' + got + ' / ' + all + '</span></div>' +
      milHTML() + sec('剧情与探索', grp('story')) + sec('等级', grp('lv')) + sec('排位赛季', grp('season'), '本赛季每达到一个新段位获得一个S2称号，已有S1称号保留。') +
      '<section class="md-sec"><h3>属性称号 <small>' + nT + ' / ' + TT.length + '</small></h3><p class="hint">按精灵的种类数计算：同一条进化线的精灵算 1 种，有两个属性的精灵两个属性都算。</p>' + tabs + rows + '</section>';
  }
  function milHTML() {
    var r = milRank(), top = r >= RANKS_MIL.length - 1, c = MIL_COST[r], xp = acc.meritXp || 0;
    return '<section class="mil"><div class="mil-badge"><small>军衔</small><b>' + milName() + '</b></div><div class="mil-tx">' +
      '<p>功勋点 <b>' + fmt(acc.merit || 0) + '</b> · 功勋经验 <b>' + fmt(xp) + '</b>' + (top ? '' : ' / ' + fmt(c)) + '</p>' +
      (top ? '<p class="hint">已经是最高军衔了。</p>' : '<div class="exp-bar"><i style="width:' + Math.min(100, xp / c * 100) + '%"></i></div><p class="hint">下一级：' + RANKS_MIL[r + 1] + '（晋升消耗 ' + fmt(c) + ' 功勋经验）。每获得一个称号都会得到功勋点，同时得到等额的功勋经验。</p>') +
      '<p class="mil-path">' + MIL_TIERS.map(function (t, ti) { var cur = MIL_TIER_OF[r]; return '<span class="' + (ti < cur ? 'past' : ti === cur ? 'cur' : '') + '">' + (ti === cur ? RANKS_MIL[r] : Array.isArray(t) ? (ti === 0 ? '士兵' : t[0]) : t) + '</span>'; }).join('<i>›</i>') + '</p></div>' +
      (top ? '' : '<button type="button" class="btn primary" data-promote="1"' + (xp >= c ? '' : ' disabled') + '>晋升</button>') + '</section>';
  }
  var NURSERY_BG = 'images/base/nursery.webp';
  function enterNursery(back) {
    var keeper = mon(nursery().keeper), imgs = [NURSERY_BG], fromDeck = ex.view === 'area' && ex.area === '神农架';
    if (keeper) imgs.push(form(keeper).img);
    var icons = document.createElement('template');
    icons.innerHTML = nursery().slots.map(function (slot) { return slot ? H.itemIcon(slot.k) : ''; }).join('');
    icons.content.querySelectorAll('img').forEach(function (im) { imgs.push(im.getAttribute('src')); });
    loadDestination('正在前往精灵保育区…', imgs, function () {
      ex.shipBack = back || null; ex.nurseryBackArea = fromDeck; ex.fpanel = null; ex.view = 'nursery'; ex.area = '神农架'; ex.planet = 'jingchu';
      if (page === 'explore') renderExplore(); else go('explore');
    });
  }
  function renderNursery() {
    var keys = MAT_ORDER.filter(function (k) { return MATS[k].hatch && acc.items[k] > 0; });
    var count = keys.reduce(function (n, k) { return n + acc.items[k]; }, 0);
    var staff = mon(nursery().keeper), art = staff && form(staff), energy = staff ? GROW.staffEnergy(acc, staff.u, Date.now()) : null;
    var keeper = art ? estateWalkingFig('nursery-keeper', '', staff.sid, art.stage, [53, 83, 18, 5],
      estateWorkerContent(art, energy, GROW.staffEnergyMax(staff), 'data-staff-energy="' + staff.u + '"')) : '';
    var arrange = '<button type="button" class="nursery-arrange" data-nursery-staff aria-haspopup="dialog"><span aria-hidden="true">🥚</span><b>保育精灵</b><small data-estate-staff-status>' +
      (art ? estateStaffStatus(energy) : '派驻') + '</small></button>';
    $('pg-explore').innerHTML = '<section class="nursery-page home-page"><div class="crumb home-crumb"><button type="button" class="btn ghost" id="nursery-back">‹ ' + (ex.nurseryBackArea ? '返回保育区' : '返回舰体图') + '</button>' +
      '<b class="home-name">精灵保育区</b><span class="hint nursery-stock">精元库存 <b>' + count + '</b> 个</span>' +
      (window.CLOUD && CLOUD.user() ? '<div class="nursery-gift-actions"><button type="button" class="btn" data-nursery-gifts="send" aria-haspopup="dialog">赠送精元</button>' +
        '<button type="button" class="btn ghost" data-nursery-gifts="inbox" aria-haspopup="dialog">收到的礼物</button></div>' : '') + '</div>' +
      '<div class="base-stage nursery-stage" style="--home-backdrop:url(' + new URL(NURSERY_BG, document.baseURI).href + ')">' +
      '<div class="home-room nursery-room"><img class="home-bg" src="' + NURSERY_BG + '" alt=""><div class="nursery-slots">' +
      nurseryCards(keys.length > 0) + '</div><div class="nursery-keeper-layer">' + keeper + '</div></div>' +
      arrange + sceneGoHTML('home') + '</div></section>';
    nurseryTick();
  }
  function nurseryCards(available) {
    var N = nursery();
    return N.slots.map(function (x, i) {
      var H0 = x && MATS[x.k].hatch, left = x ? hatchLeft(x) : 0;
      var label = '孵化仓 ' + (i + 1), name = x ? itemName(x.k) : label;
      return '<article class="nursery-slot' + (x ? left ? ' growing' : ' ready' : ' empty') + '" aria-label="' + label + '">' +
        '<div class="nursery-orb">' + (x ? H.itemIcon(x.k) : '<span aria-hidden="true">0' + (i + 1) + '</span>') + '</div>' +
        '<div class="nursery-slot-info"><h3 title="' + esc(name) + '">' + esc(name) + '</h3>' +
        (left ? '<progress max="' + H0.min * 60000 + '" value="' + GROW.hatchWork(acc, x, Date.now()) + '" data-hatchprogress="' + i + '" aria-label="孵化进度"></progress>' : '') +
        '<div class="nursery-slot-action">' + (!x ? '<button type="button" class="btn" data-nursery-pick="' + i + '"' + (available ? '' : ' disabled') + '>放入精元</button>' :
          left ? '<time aria-label="孵化剩余时间" data-hatchleft="' + i + '">' + farmLeftText({ _ms:left }) + '</time>' :
            '<button type="button" class="btn primary" data-hatch="' + i + '">孵化</button>') + '</div></div></article>';
    }).join('');
  }
  function nurseryStaff(opener) {
    var keeper = nursery().keeper;
    estateStaff(opener, {
      key:'nursery', title:'保育精灵', from:keeper == null ? null : keeper,
      note:'每协助一个孵化槽消耗 1 精力。收回后每小时恢复 10。', empty:'保育槽位空着',
      detail:function (m) { var rank = LIFE.level(m, 'nurse'); return rank ? LIFE.name('nurse', rank) + ' · 孵化速度 +' + rank * 10 + '%' : ''; },
      block:GROW.nurseryBlock, op:'hatch', act:'keeper', refresh:nurseryRefresh
    });
  }
  function estateStaff(opener, spec) {
    var id = spec.key + '-staff';
    if ($(id)) return;
    var from = spec.from, current = mon(from);
    var choices = estateChoices(from, spec.block, function (m, now) { return GROW.staffEnergy(acc, m.u, now); });
    var d = document.createElement('div'); d.id = id; d.className = 'soc-dlg';
    var art = current && form(current);
    d.innerHTML = '<section class="soc-box bp-box estate-picker-box" role="dialog" aria-modal="true" aria-labelledby="' + id + '-title"><span class="tape l"></span><span class="tape r"></span>' +
      '<h2 id="' + id + '-title">' + spec.title + '</h2><p class="hint">' + spec.note + '</p>' +
      '<div class="farm-helper-current">' + (art ? '<img class="it-ic" src="' + esc(art.img) + '" alt=""><div><b>' + esc(art.name) +
        '</b><small>' + esc(spec.detail(current)) + ' · 精力 ' + GROW.staffEnergy(acc, from, Date.now()) + ' / ' + GROW.staffEnergyMax(current) + '</small></div><button type="button" class="btn" data-staff-act="out">收回</button>' :
        '<span aria-hidden="true">＋</span><b>' + spec.empty + '</b>') + '</div>' +
      estateChoiceList(choices, function (m) { return ' data-staff-act="put" data-staff-unit="' + m.u + '"'; }, function (c) { return estateStaffDetail(c, spec.detail); }) +
      '<div class="soc-foot"><button type="button" class="btn primary" data-staff-act="close">关闭</button></div></section>';
    function close() {
      d.remove();
      var next = opener.isConnected ? opener : $('pg-explore').querySelector('[data-' + id + ']');
      if (next) next.focus({ preventScroll: true });
    }
    d.addEventListener('click', function (e) {
      if (d.dataset.busy) return;
      var b = e.target.closest('[data-staff-act]'), key = b && b.dataset.staffAct;
      if (e.target === d || key === 'close') { close(); return; }
      if (!key || b.disabled) return;
      var u = key === 'out' ? null : +b.dataset.staffUnit;
      d.dataset.busy = '1'; b.disabled = true;
      txRun(spec.op, { a:spec.act, u:u, from:from }, function () { spec.refresh(); close(); }, function (err) {
        delete d.dataset.busy; b.disabled = false; if (err) toast(err);
      });
    });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !d.dataset.busy) { e.stopPropagation(); close(); } });
    document.body.appendChild(d); (d.querySelector('.farm-helper:enabled') || d.querySelector('[data-staff-act="close"]')).focus({ preventScroll: true });
  }
  function nurseryChoose(i) {
    if (nursery().slots[i]) return;
    var keys = MAT_ORDER.filter(function (k) { return MATS[k].hatch && acc.items[k] > 0; });
    var old = $('nursery-pick'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'nursery-pick';
    d.innerHTML = '<section class="soc-box nursery-picker" role="dialog" aria-modal="true" aria-labelledby="nursery-pick-title"><header><h2 id="nursery-pick-title">选择精元 · 孵化槽 ' + (i + 1) + '</h2><button type="button" class="btn ghost" data-nursery-close>关闭</button></header><div class="nursery-essences">' + keys.map(function (k) { return '<button type="button" class="nursery-essence" data-nursery-essence="' + k + '"><span>' + H.itemIcon(k) + '</span><b>' + esc(itemName(k)) + '</b><small>持有 ×' + acc.items[k] + ' · ' + growText(MATS[k].hatch.min) + '</small></button>'; }).join('') + '</div></section>';
    function close() { d.remove(); var b = document.querySelector('[data-nursery-pick="' + i + '"]'); if (b) b.focus({ preventScroll: true }); }
    d.addEventListener('click', function (e) { var b = e.target.closest('[data-nursery-essence]'); if (b) { var k = b.dataset.nurseryEssence; close(); nurseryPut(i, k); } else if (e.target === d || e.target.closest('[data-nursery-close]')) close(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    document.body.appendChild(d); d.querySelector('button').focus({ preventScroll: true });
  }
  function nurseryRefresh() { if (page === 'explore' && ex.view === 'nursery') renderNursery(); }
  function nurseryTick() {
    clearInterval(ex.farmTick);
    ex.farmTick = setInterval(function () {
      if (page !== 'explore' || ex.view !== 'nursery') { clearInterval(ex.farmTick); return; }
      var flip = false;
      nursery().slots.forEach(function (x, i) { if (!x) return; var el = document.querySelector('[data-hatchleft="' + i + '"]'), left = hatchLeft(x); if (!left && el) flip = true; else if (el) { el.textContent = farmLeftText({ _ms: left }); var p = document.querySelector('[data-hatchprogress="' + i + '"]'); if (p) p.value = GROW.hatchWork(acc, x, Date.now()); } });
      estateEnergyTick(Date.now());
      if (flip) $('pg-explore').querySelector('.nursery-slots').innerHTML = nurseryCards(MAT_ORDER.some(function (k) { return MATS[k].hatch && acc.items[k] > 0; }));
    }, 1000);
  }
  function nurseryPut(i, k) {
    var N = nursery(); if (i < 0 || i >= NURSERY_N || N.slots[i] || !MATS[k] || !MATS[k].hatch || !(acc.items[k] > 0)) return;
    txRun('hatch', { a: 'put', i: i, k: k }, function () {   // 走交易（grow.js）：放入的时间由服务器记
      toast('把「' + itemName(k) + '」放进了孵化槽 ' + (i + 1) + '，约 ' + farmTimeText(hatchLeft(nursery().slots[i])) + ' 后可以孵化。');
      nurseryRefresh();
      if (nursery().slots[i].rate) estateWork(document.querySelector('#pg-explore .nursery-keeper'), 'nurse');
    });
  }
  function nurseryHatch(i) {
    var N = nursery(), x = N.slots[i]; if (!x || hatchLeft(x)) return;
    txRun('hatch', { a: 'hatch', i: i }, function (res) {   // 走交易（grow.js）：孵出的精灵由服务器生成
      nurseryRefresh(); renderRes && renderRes();

      checkTitles();
    });
  }
  /* ---------- 冶炼房：黄石 · 冶炼工坊 ---------- */
  var FORGE = GROW.FORGE, FORGE_Q = GROW.FORGE_Q, FORGE_BG = 'images/base/forge.webp';
  var GX_KEYS = GROW.GX_KEYS, GX_IN = GROW.GX_IN, GX_SRC = GROW.GX_SRC;
  var gxOut = GROW.gxOut;
  function gxState() {
    if (GX_SRC.indexOf(ex.gxFrom) < 0) ex.gxFrom = GX_SRC.find(function (k) { return (acc.items[k] || 0) >= GX_IN; }) || GX_KEYS[0];
    return { from:ex.gxFrom };
  }
  var forgeOf = GROW.forgeRecipe;
  function forgeOutText(r, n) {
    return Object.keys(r.out).map(function (k) { return itemName(k) + ' ×' + r.out[k] * (n || 1); }).join('、');
  }
  function tradeTile(k, attr, price) {
    return '<button type="button" class="ib-it" ' + attr + ' aria-haspopup="dialog"><span class="ib-ic">' + H.itemIcon(k) +
      '</span><b>' + esc(itemName(k)) + '</b><span class="cnt">×' + fmt(acc.items[k] || 0) + '</span>' +
      (price ? '<small>' + esc(price) + '</small>' : '') + '</button>';
  }
  function shopTileAction(kind, k) { return 'data-shop-product="' + kind + '" data-shop-key="' + k + '"'; }
  function tradeStock(groups, tile, showBalance, tabs) {
    return '<section class="itembox trade-stock">' +
      (showBalance ? '<div class="storage-toolbar"><span class="storage-energy"><img src="images/items/energy.png" alt="">能量 <b>' + fmt(acc.energy) + '</b></span>' + (tabs || '') + '</div>' : '') +
      '<div class="trade-scroll">' + groups.map(function (group) {
        return '<section class="trade-group"><h3>' + group[0] + '</h3><div class="ib-grid">' + group[1].map(tile).join('') + '</div></section>';
      }).join('') + '</div></section>';
  }
  function renderTradePage(title, links, contents, shortcut) {
    $('pg-explore').innerHTML = '<div class="trade-page"><header class="crumb home-crumb">' + links +
      '<b class="home-name">' + title + '</b>' + (shortcut || '') + '</header>' + contents + '</div>';
  }
  var FORGE_CAT = [
    ['all','全部',[]], ['cap','捕捉装置',['cap2','cap3']], ['med','药剂',['pot100','pot200','pp10','pp20','antidote']],
    ['ess','精元',['lcEssence']], ['tool','道具',null], ['gx','特产互换',[]]
  ];
  function forgeCatOf(r) {
    var cat = FORGE_CAT.find(function (c) { return c[2] && c[2].indexOf(r.id) >= 0; });
    return cat ? cat[0] : 'tool';
  }
  function forgeSkillText(m) {
    var skills = LIFE.skills(m), labels = [];
    if (skills.smelt) labels.push(LIFE.name('smelt', skills.smelt) + ' · 速度 +' + skills.smelt * 10 + '%');
    if (skills.luck) labels.push(LIFE.name('luck', skills.luck) + ' · ' + skills.luck * 10 + '% 概率翻倍');
    return labels.join(' / ');
  }
  function forgeStaff(opener) {
    estateStaff(opener, {
      key:'forge', title:'冶炼精灵', from:GROW.forgeState(acc).staff,
      note:'每协助一批消耗 1 精力，收回后每小时恢复 10。幸运按批次判定，触发时整批产出翻倍。',
      empty:'暂无派驻精灵', detail:forgeSkillText, block:GROW.forgeBlock, op:'forge', act:'staff', refresh:forgeRefresh
    });
  }
  function enterForge(back) {
    var m = mon(GROW.forgeState(acc).staff), imgs = [FORGE_BG];
    if (m) imgs.push(form(m).img);
    loadDestination('正在前往黄石冶炼房…', imgs, function () {
      ex.shipBack = back || null; ex.view = 'forge'; ex.area = '黄石'; ex.planet = 'jingchu';
      renderExplore();
    });
  }
  function dotForge() {
    var first = acc && GROW.forgeState(acc).jobs[0];
    return !!first && first.until <= Date.now();
  }
  function forgeInRoom() { return page === 'explore' && ex.view === 'forge'; }
  function forgeRefresh() {
    if (forgeInRoom()) renderForge();
    navDots();
  }
  function renderForge() {
    var m = mon(GROW.forgeState(acc).staff), art = m && form(m), energy = m ? GROW.staffEnergy(acc, m.u, Date.now()) : null;
    var worker = art ? estateWalkingFig('forge-worker', '', m.sid, art.stage, [77, 87, 10, 4],
      estateWorkerContent(art, energy, GROW.staffEnergyMax(m), 'data-staff-energy="' + m.u + '"')) : '';
    $('pg-explore').innerHTML = '<section class="home-page forge-room-page"><div class="crumb home-crumb"><button type="button" class="btn ghost" id="forge-back">‹ 返回冶炼工坊</button><b class="home-name">黄石 · 冶炼房</b></div>' +
      '<div class="base-stage forge-stage" style="--home-backdrop:url(' + new URL(FORGE_BG, document.baseURI).href + ')">' +
      '<div class="home-room forge-room"><img class="home-bg" src="' + FORGE_BG + '" alt=""><div class="forge-worker-layer">' + worker + '</div>' +
      '<button type="button" class="forge-console" data-forge-panel="recipes" aria-label="查看冶炼配方" aria-haspopup="dialog"></button></div>' +
      '<div class="forge-actions"><button type="button" class="scene-go" data-forge-panel="recipes" aria-haspopup="dialog"><span aria-hidden="true">🔥</span><b>冶炼配方</b></button>' +
      '<button type="button" class="scene-go" data-forge-panel="queue" aria-haspopup="dialog"><span aria-hidden="true">📋</span><b>冶炼队列</b><small data-forge-count></small></button>' +
      '<button type="button" class="scene-go forge-collect" data-forge-collect><span aria-hidden="true">🧺</span><b>一键收获</b><small data-forge-ready></small></button></div>' +
      '<button type="button" class="nursery-arrange" data-forge-staff aria-haspopup="dialog"><span aria-hidden="true">🔥</span><b>冶炼精灵</b><small data-estate-staff-status>' +
      (art ? estateStaffStatus(energy) : '派驻') + '</small></button></div></section>';
    forgeTick(true);
  }
  function forgeConsole(job) {
    if (!job) return '<b>冶炼炉空闲</b><small>点击选择配方</small>';
    var recipe = forgeOf(job.id);
    return '<b>' + esc(forgeOutText(recipe, job.n)) + '</b><small>冶炼中 · <time data-forge-time="' + job.until + '"></time></small>' +
      '<progress max="' + recipe.sec * job.n * 1000 + '" aria-label="冶炼进度"></progress>';
  }
  function forgeQueueHTML(now) {
    var jobs = GROW.forgeState(acc).jobs;
    if (!jobs.length) return '<p class="hint">队列为空。选一个配方就可以开炉。</p>';
    return '<ol class="forge-orders">' + jobs.map(function (job) {
      var r = forgeOf(job.id), done = job.until <= now, waiting = job.from > now;
      var status = done ? '<b class="forge-done">可收获</b>' : waiting
        ? '排队中 · <time data-forge-time="' + job.from + '"></time>后开炉'
        : '冶炼中 · 剩余 <time data-forge-time="' + job.until + '"></time>';
      return '<li>' + H.itemIcon(Object.keys(r.out)[0]) + '<div><b>' + esc(forgeOutText(r, job.n)) + '</b><small>' + status + '</small></div>' +
        (waiting ? '<button type="button" class="btn ghost" data-forge-cancel="' + job.seq + '">取消</button>' : '') + '</li>';
    }).join('') + '</ol>';
  }
  function forgeRecipeHTML() {
    if (!FORGE_CAT.some(function (c) { return c[0] === ex.fgCat; })) ex.fgCat = 'all';
    var tabs = '<div class="fparts forge-tabs" role="tablist" aria-label="配方类别">' + FORGE_CAT.map(function (c) {
      var on = c[0] === ex.fgCat;
      return '<button type="button" role="tab" class="tab' + (on ? ' on' : '') + '" aria-selected="' + on + '" data-fgcat="' + c[0] + '">' + c[1] + '</button>';
    }).join('') + '</div>';
    var speed = GROW.forgeNextRanks(acc, Date.now()).speed;
    var cards = ex.fgCat === 'gx' ? '<button type="button" class="fs-seed forge-recipe" data-shop-product="gx" data-shop-key="swap" aria-haspopup="dialog">' +
      H.itemIcon('m_mcry') + '<span><b>特产互换</b><small>即时兑换</small></span></button>' :
      FORGE.filter(function (r) { return ex.fgCat === 'all' || forgeCatOf(r) === ex.fgCat; }).map(function (r) {
        return '<button type="button" class="fs-seed forge-recipe" data-shop-product="forge" data-shop-key="' + r.id + '" aria-haspopup="dialog">' +
          H.itemIcon(Object.keys(r.out)[0]) + '<span><b>' + esc(forgeOutText(r, 1)) + '</b><small>' +
          farmTimeText(GROW.forgeDuration(r.sec * 1000, speed)) + ' / 份</small></span></button>';
      }).join('');
    return tabs + '<div class="fs-list forge-recipes">' + cards + '</div>';
  }
  var forgeTickKey = '';
  function forgeTick(force) {
    if (!forgeInRoom()) return;
    var el = $('pg-explore'), panel = $('forge-room-panel'), consoleButton = el.querySelector('.forge-console');
    if (!consoleButton) return;
    var now = Date.now(), F = GROW.forgeState(acc), jobs = F.jobs, ready = jobs.filter(function (j) { return j.until <= now; });
    var current = jobs[ready.length], key = F.seq + ':' + ready.length + ':' + jobs.length + ':' + (current ? current.until : '');
    if (force || key !== forgeTickKey) {
      forgeTickKey = key;
      consoleButton.innerHTML = forgeConsole(current);
      el.querySelector('[data-forge-count]').textContent = jobs.length + '/' + GROW.FORGE_QUEUE_MAX;
      var badge = el.querySelector('[data-forge-ready]');
      badge.textContent = ready.length || '';
      el.querySelector('[data-forge-collect]').disabled = !ready.length;
      var queue = panel && panel.querySelector('[data-forge-orders]');
      if (queue) queue.innerHTML = forgeQueueHTML(now);
      if (panel && panel.dataset.kind === 'queue') panel.querySelector('[data-forge-collect]').disabled = !ready.length;
    }
    [el, panel].forEach(function (root) {
      if (!root) return;
      root.querySelectorAll('[data-forge-time]').forEach(function (clock) {
        var label = farmTimeText(+clock.dataset.forgeTime - now);
        if (clock.textContent !== label) clock.textContent = label;
      });
    });
    var progress = consoleButton.querySelector('progress');
    if (progress && current) progress.value = progress.max - current.work + Math.max(0, now - current.from) * (10 + current.speed) / 10;
    estateEnergyTick(now);
  }
  setInterval(forgeTick, 500);
  function forgePanel(kind, opener) {
    if ($('forge-room-panel')) return;
    var d = document.createElement('div'), queue = kind === 'queue';
    d.id = 'forge-room-panel'; d.className = 'soc-dlg'; d.dataset.kind = kind;
    d.innerHTML = '<section class="soc-box bp-box forge-box" role="dialog" aria-modal="true" aria-labelledby="forge-panel-title">' +
      '<h2 id="forge-panel-title">' + (queue ? '冶炼队列' : '冶炼配方') + '</h2>' +
      (queue ? '<p class="hint">一次开一炉，离线时也会继续。取消未开炉订单可退回材料。</p><div class="forge-panel-list" data-forge-orders></div>' :
        '<div class="forge-panel-list" data-forge-recipes>' + forgeRecipeHTML() + '</div>') +
      '<div class="soc-foot">' + (queue ? '<button type="button" class="btn primary" data-forge-collect>一键收获</button>' : '') +
      '<button type="button" class="btn ghost" data-forge-close>关闭</button></div></section>';
    function close() { d.remove(); if (opener.isConnected) opener.focus({ preventScroll:true }); }
    d.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (e.target === d || b && b.hasAttribute('data-forge-close')) { close(); return; }
      if (!b || b.disabled) return;
      if (b.dataset.fgcat) {
        ex.fgCat = b.dataset.fgcat; d.querySelector('[data-forge-recipes]').innerHTML = forgeRecipeHTML();
        d.querySelector('[data-fgcat="' + ex.fgCat + '"]').focus({ preventScroll:true });
      }
      if (b.hasAttribute('data-forge-collect')) forgeAction(b, 'collect');
      if (b.dataset.forgeCancel) forgeAction(b, 'cancel', +b.dataset.forgeCancel);
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    document.body.appendChild(d); forgeTick(true);
    d.querySelector('[data-forge-close]').focus({ preventScroll:true });
  }
  var forgeBusy = false;
  function forgeAction(button, act, seq) {
    if (forgeBusy) return;
    var args = { a:act, seq:seq };
    if (act === 'collect') {
      var now = Date.now(), done = GROW.forgeState(acc).jobs.filter(function (job) { return job.until <= now; });
      if (!done.length) return;
      args.through = done[done.length - 1].seq;
    }
    forgeBusy = button.disabled = true;
    txRun('forge', args, function (r) {
      forgeBusy = false;
      renderRes(); forgeTick(true); navDots();
      if (r.gain) {
        var items = Object.keys(r.gain).map(function (k) { return itemName(k) + ' ×' + fmt(r.gain[k]); });
        toast('已收获 ' + items.join('、') + (r.bonus ? '。幸运触发，' + r.bonus + ' 批产出翻倍！' : '。'));
      } else toast('已取消，材料已退回储存箱。');
    }, function (err) { forgeBusy = button.disabled = false; forgeTick(true); if (err) toast(err); });
  }

  /* ---------- 太空种植园：恩施 · 生态舱 ----------
   * 四块田。种下 1 颗药草种子，8 小时后收获药草 ×40–60，种子退回。离开游戏也照常计时。 */
  function farmN() { return GROW.farmN(acc); }
  function farm() {
    var F = GROW.farmView(acc, Date.now()), n = farmN(), out = [];
    for (var i = 0; i < n; i++) { var p = F.plots[i]; out.push(p && SEEDS[p.seed] && p.t > 0 ? p : null); }
    F.plots = out;
    return F;
  }
  function farmReady(p) { return GROW.farmReady(p, Date.now()); }
  function farmLeftText(p) {
    return farmTimeText(p._ms != null ? p._ms : GROW.farmMatures(p) - Date.now());  // _ms：精灵保育仓的剩余时间
  }
  function farmTimeText(ms) {
    var sec = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    return (h ? h + ' 小时 ' : '') + (h || m ? m + ' 分 ' : '') + s + ' 秒';
  }
  var FARM_BG = 'images/base/farm-expanded.webp';
  // 田块索引按从左到右、由远及近对应存档，行宽与行距随景深增大。
  var FARM_ROWS = [
    { y:45, step:8.7, w:7.1, h:6.1 }, { y:55.5, step:10.4, w:8.6, h:7.5 },
    { y:68.5, step:12.5, w:10.2, h:9.2 }, { y:84.5, step:15.1, w:12.5, h:11.5 }
  ];
  var FARM_POS = Array.from({ length:GROW.FARM_MAX }, function (_, i) {
    var row = FARM_ROWS[Math.floor(i / 5)], x = 50 + (i % 5 - 2) * row.step;
    return { t:[x,row.y], b:[x + row.w * .23,row.y - row.h * .13], w:row.w, h:row.h };
  });
  var SPROUT_SVG = '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23422b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"><path d="M32 58V30" fill="none"/><path d="M32 38c-2-10-10-14-20-13 1 10 8 15 20 13z" fill="#7cc95a"/><path d="M32 31c2-11 11-16 22-15-1 11-10 16-22 15z" fill="#5fb548"/></g></svg>';
  function farmReadyN() { if (!acc || !farmOpen()) return 0; return farm().plots.filter(farmReady).length; }
  function farmClock(p, now) {   // 气泡下面的短倒计时：2:05:33
    var sec = Math.max(0, Math.ceil((GROW.farmMatures(p) - (now || Date.now())) / 1000)), h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
    return h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x;
  }
  function farmState(i, F) {
    var p = F.plots[i];
    return i >= GROW.FARM_N + GROW.FARM_EXTRA_MAX ? 'future' : i >= farmN() ? 'lock' : !p ? 'empty' : farmReady(p) ? 'ready' : 'grow';
  }
  function farmBubbleState(p) {
    return Number(!farmReady(p) && Date.now() >= GROW.farmNextWater(p)) + 2 * Number(!p.fertilized && (acc.items.fertilizer || 0) > 0);
  }
  function farmBubbles(p, i, state) {
    if (!p) return '';
    var pos = FARM_POS[i].t;
    if (state == null) state = farmBubbleState(p);
    function bubble(action, icon, label) {
      return '<button type="button" data-fcare="' + action + '" data-fplot="' + i + '" data-fplanted="' + p.t +
        '" title="' + label + '" aria-label="田 ' + (i + 1) + ' · ' + label + '">' + icon + '</button>';
    }
    return '<div class="fp-care" data-fcare-state="' + state + '" style="left:' + (pos[0] - 2.7) + '%;top:' + (pos[1] - 3) + '%">' +
      (state & 1 ? bubble('water','💧','浇水') : '') + (state & 2 ? bubble('fertilize','🌾','施肥') : '') + '</div>';
  }
  function farmSoil(i, state, crop, attrs, tip) {
    var P = FARM_POS[i], grown = state === 'grow' || state === 'ready';
    return '<button type="button" class="fp-soil"' + attrs + ' tabindex="-1" style="left:' + P.t[0] + '%;top:' + P.t[1] +
      '%" aria-label="' + esc(tip) + '"><span class="fp-no" aria-hidden="true">' + (i + 1) + '</span>' +
      (grown ? '<span class="fp-crop' + (state === 'ready' ? ' ripe' : '') + '">' + (state === 'ready' ? H.itemIcon(crop) : SPROUT_SVG) + '</span>' : '') + '</button>';
  }
  function farmPlotDepth(P) { return ' style="--plot-w:' + P.w + '%;--plot-h:' + P.h + '%"'; }
  function farmPlotHTML(i, F) {
    F = F || farm();
    var P = FARM_POS[i], st = farmState(i, F), p = F.plots[i], S = p && SEEDS[p.seed];
    var locked = st === 'lock' || st === 'future', attrs = ' data-fpi="' + i + '"' + (st === 'future' ? ' disabled' : '');
    var ic = locked ? '<span class="fp-sym">🔒</span>' : st === 'empty' ? '<span class="fp-sym">＋</span>' : H.itemIcon(st === 'ready' ? S.crop : p.seed);
    var lab = st === 'future' ? '未开放' : st === 'lock' ? (i === farmN() ? '扩建' : '待解锁') : st === 'empty' ? '种植' : st === 'ready' ? '成熟' : farmClock(p);
    var tip = '田 ' + (i + 1) + (locked || !S ? ' · ' + lab : ' · ' + itemName(S.crop) + ' · ' + (st === 'ready' ? '已成熟，点击查看收获和施肥' : '还要 ' + farmLeftText(p) + '，点击照料'));
    return '<div class="fp fp-' + st + '" data-fp="' + i + '"' + farmPlotDepth(P) + '>' + farmSoil(i, st, S && S.crop, attrs, tip) +
      '<button type="button" class="fp-bub"' + attrs + ' style="left:' + P.b[0] + '%;top:' + P.b[1] + '%" title="' + esc(tip) +
      '" aria-label="' + esc(tip) + '"><span class="fp-ic">' + ic + '</span><span class="fp-lab" data-fpclock="' + i + '">' + lab +
      '</span></button>' + farmBubbles(p, i) + '</div>';
  }
  var FARM_JOB_NAME = { sow:'代理种植', water:'代理浇水', fertilize:'代理施肥', harvest:'代理收获' };
  // 巡走路线覆盖田地；田块不参与精灵的地形限制。
  var FARM_WALK = { sow:[34, 65, 26, 17], water:[66, 62, 26, 14], fertilize:[50, 76, 33, 16], harvest:[49, 64, 34, 17] };
  function farmHelper(F, job) {
    var slot = GROW.farmJob(F, job), m = slot && mon(slot.u);
    return m ? Object.assign({ u:m.u, sid:m.sid }, form(m)) : null;
  }
  function farmHelperKey(art) { return art ? JSON.stringify([art.u, art.sid, art.stage, art.img, art.name]) : ''; }
  function estateWalkingFig(cls, attrs, sid, stage, pos, body) {
    var w = baseFigW(sid, stage, 'r1', pos[1]);
    return '<div class="hm-fig estate-walker ' + cls + '"' + attrs + ' data-walk-x="' + pos[2] + '" data-walk-y="' + pos[3] +
      '" data-csid="' + esc(sid || '') + '" data-cst="' + (stage || 0) + '" style="left:' + pos[0] + '%;top:' + pos[1] + '%;--fw:' + w + '">' + body + '</div>';
  }
  function estateWorkerContent(art, energy, max, attr) {
    return '<button type="button" class="hm-poke" data-estate-tip aria-expanded="false" aria-label="查看' + esc(art.name) + '的精力">' +
      '<img src="' + esc(art.img) + '" alt="" draggable="false"></button><span class="hm-tip">' + esc(art.name) +
      (energy == null ? '' : '<small>精力 <span data-estate-energy ' + (attr || '') + '>' + energy + '</span>/' + max + '</small>') +
      '</span><span class="estate-tired" role="img" aria-label="筋疲力竭" title="筋疲力竭"' + (energy === 0 ? '' : ' hidden') + '>😓</span>';
  }
  function estateHop(el) {
    el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop');
  }
  function updateEstateEnergy(el, energy) {
    var before = +el.textContent;
    if (before !== energy) el.textContent = energy;
    var figure = el.closest('.estate-walker'), tired = figure && figure.querySelector('.estate-tired');
    if (tired && tired.hidden !== (energy > 0)) tired.hidden = energy > 0;
    if (figure && before > energy) estateWork(figure, estateJob(figure));
  }
  function estateEnergyTick(now) {
    var scene = $('pg-explore'), el = scene.querySelector('[data-staff-energy]');
    if (!el) return;
    var energy = GROW.staffEnergy(acc, +el.dataset.staffEnergy, now), label = scene.querySelector('[data-estate-staff-status]');
    updateEstateEnergy(el, energy);
    var status = estateStaffStatus(energy);
    if (label && label.textContent !== status) label.textContent = status;
  }
  document.addEventListener('click', function (e) {
    var button = e.target.closest('[data-estate-tip]');
    document.querySelectorAll('[data-estate-tip][aria-expanded="true"]').forEach(function (old) {
      if (old !== button) old.setAttribute('aria-expanded', 'false');
    });
    if (!button) return;
    var figure = button.closest('.estate-walker'), open = button.getAttribute('aria-expanded') !== 'true';
    estateHop(figure);
    button.setAttribute('aria-expanded', open);
    if (open) estateSpeak(figure, estateIdleTalk(figure));
  });
  function farmHelperFigure(job, art, F) {
    var attrs = ' data-farm-agent="' + job + '"', control = ' type="button" data-fpanel="helper:' + job + '" aria-haspopup="dialog"';
    if (!art) return F && job === 'water' ? '<button class="farm-helper-spot"' + attrs + control +
      '><span aria-hidden="true">＋</span><b>代理浇水</b></button>' : '';
    var m = F && mon(art.u), energy = m ? GROW.farmEnergy(F, m, Date.now()) : art.energy;
    return estateWalkingFig('farm-helper-fig', attrs + ' data-farm-identity="' + esc(farmHelperKey(art)) + '"', art.sid, art.stage, FARM_WALK[job],
      estateWorkerContent(art, energy, m ? GROW.staffEnergyMax(m) : art.maxEnergy || 100, m ? 'data-fhelper-energy="' + art.u + '"' : ''));
  }
  function farmRoomHTML(plots, helpers) {
    return '<div class="home-room farm-room" id="farm-room"><img class="home-bg" src="' + FARM_BG + '" alt="太空种植园">' + plots +
      '<div class="farm-helpers">' + GROW.FARM_JOBS.map(helpers).join('') + '</div></div>';
  }
  function farmVisitorRoom(d) {
    var now = Date.now() + (d.offset || 0), helpers = d.helpers || { water:d.helper };
    return farmRoomHTML(FARM_POS.map(function (pos, i) {
      var p = d.plots[i], s = p && SEEDS[p.seed], ripe = GROW.farmReady(p, now), v = p && p.steal || { n: 0 };
      var why = { done: '已偷过', half: '已保护', cap: '今日已满', delegate:'代理收获' };
      var lab = i >= d.n ? '未开放' : !s ? '空田' : !ripe ? farmClock(p, now) : v.n ? '偷 +' + v.n : (why[v.why] || '已成熟');
      var tip = '田 ' + (i + 1) + (s ? ' · ' + itemName(s.crop) + ' · 剩余 ' + p.remaining + ' 份 · ' + lab : ' · ' + lab);
      var attrs = ' data-vfarmplot="' + i + '"' + (v.n > 0 && ripe ? '' : ' disabled');
      var st = i >= d.n ? 'future' : ripe ? 'ready' : s ? 'grow' : 'empty';
      return '<div class="fp fp-' + st + '"' + farmPlotDepth(pos) + '>' + farmSoil(i, st, s && s.crop, attrs, tip) +
        '<button type="button" class="fp-bub"' + attrs + ' style="left:' + pos.b[0] + '%;top:' + pos.b[1] + '%" title="' + esc(tip) +
        '" aria-label="' + esc(tip) + '"><span class="fp-ic">' + (s ? H.itemIcon(ripe ? s.crop : p.seed) : '<span class="fp-sym">' +
          (i >= d.n ? '🔒' : '—') + '</span>') + '</span><span class="fp-lab">' + esc(lab) + '</span></button></div>';
    }).join(''), function (job) { return farmHelperFigure(job, helpers[job], false); });
  }
  function farmRulesHTML() { return '<p>只能偷好友已成熟的作物。每块田每一轮、每位好友限一次。每次取剩余产量的 10%，向下取整，一轮总计最多被偷走总产量的一半。</p><p>每天最多偷 ' + GROW.FARM_STEAL_DAY + ' 份作物，北京时间零点刷新。种子和种子掉落归主人，主人收获后这块田重新开始下一轮。</p>'; }
  // 左边的功能菜单（样式和基地的一样）
  function farmSideHTML() {
    var F = farm(), nEmpty = F.plots.filter(function (p, i) { return !p && i < farmN(); }).length, nReady = F.plots.filter(farmReady).length, nSeed = SEED_ORDER.reduce(function (t, k) { return t + (acc.items[k] || 0); }, 0);
    var it = function (attr, ic, t, sub, badge) { return '<button type="button" class="bs-it" ' + attr + ' title="' + t + '"><span class="bs-ic" aria-hidden="true">' + ic + (badge ? '<i class="bs-badge">' + badge + '</i>' : '') + '</span><span class="bs-t"><b>' + t + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>'; };
    var hid = false; try { hid = localStorage.getItem('hs-fside-hide') === '1'; } catch (e) {}
    return '<div class="base-side farm-side' + (hid ? ' hid' : '') + '"><button type="button" class="bs-tog" data-bstog="hs-fside-hide" aria-label="' + (hid ? '展开' : '收起') + '种植园菜单" title="' + (hid ? '展开' : '收起') + '"><span aria-hidden="true">◀</span></button><div class="bs-list">' +
      it('data-fpanel="log"', '📰', '种植园动态', '谁来过、谁偷了菜', window.HSSOCIAL && HSSOCIAL.farmNew ? HSSOCIAL.farmNew() : 0) +
      it('data-fharvest="1"', '🧺', '一键收获', nReady ? nReady + ' 块成熟了' : '还没有成熟的', nReady) +
      it('data-fpanel="sowall"', '🌱', '一键种植', nEmpty ? '空田 ' + nEmpty + ' 块' : '没有空田') +
      it('data-fpanel="shop"', '🛍', '种植商店', '能量 ' + fmt(acc.energy)) +
      it('data-fpanel="stock"', '📦', '种植仓库', '种子 ' + nSeed + ' 颗') + it('data-fpanel="rules"', 'ⓘ', '偷菜规则', '') + '</div></div>';
  }
  function estateRight(key, title, buttons) {
    var hidden = false;
    try { hidden = localStorage.getItem(key) === '1'; } catch (e) {}
    return '<div class="base-side estate-right' + (hidden ? ' hid' : '') + '"><button type="button" class="bs-tog" data-bstog="' + key +
      '" data-bstog-name="' + title + '" aria-label="' + (hidden ? '展开' : '收起') + title +
      '"><span aria-hidden="true">▶</span></button><div class="bs-list">' + buttons + '</div></div>';
  }
  function farmRightHTML(F) {
    var now = Date.now();
    return estateRight('hs-farm-agents-hide', '种植园代理菜单', GROW.FARM_JOBS.map(function (job) {
      var slot = GROW.farmJob(F, job), m = slot && mon(slot.u), title = FARM_JOB_NAME[job], energy = m ? GROW.farmEnergy(F, m, now) : null;
      return '<button type="button" class="bs-it" data-fpanel="helper:' + job + '" data-farm-status="' + job +
        '"><span class="bs-ic" aria-hidden="true">' + (job === 'harvest' ? '🧺' : LIFE.SKILLS[job].icon) + '</span><span class="bs-t"><b>' + title +
        '</b><small>' + estateStaffStatus(energy) + '</small></span></button>';
    }).join(''));
  }
  function estateStaffStatus(energy) {
    return energy == null ? '空闲' : energy === 0 ? '精灵筋疲力竭' : energy < 20 ? '精灵精力低' : '已派驻';
  }
  // 舰内家园区域的快捷入口（有东西可以收时带红点）
  function sceneGoHTML(to) {
    if (to === 'farm') return farmOpen() ? '<button type="button" class="scene-go" data-gofarm="1" title="前往种植园"><span class="sg-ic" aria-hidden="true">🌱</span><b>前往种植园</b>' + (farmReadyN() ? '<i class="sg-dot" aria-label="有成熟的作物"></i>' : '') + '</button>' : '';
    if (to === 'nursery') return '<button type="button" class="scene-go" data-gonursery><span class="sg-ic" aria-hidden="true">🥚</span><b>前往保育区</b>' +
      (dotHatch() ? '<i class="sg-dot" aria-label="有可以孵化的精元"></i>' : '') + '</button>';
    var open = homeOpen(), dot = open && home().mons.some(homeFull);
    return '<button type="button" class="scene-go" data-gohome="1"' + (open ? '' : ' disabled title="读完支线「陆羽茶室」后开放"') +
      '><span class="sg-ic" aria-hidden="true">🏠</span><b>前往基地</b>' + (dot ? '<i class="sg-dot" aria-label="有精灵可以收获经验"></i>' : '') + '</button>';
  }
  function renderFarm() {
    farmSyncHelpers();
    var F = farm(), plots = FARM_POS.map(function (P, i) { return farmPlotHTML(i, F); }).join('');
    var room = farmRoomHTML(plots, function (job) { return farmHelperFigure(job, farmHelper(F, job), F); });
    $('pg-explore').innerHTML = '<div class="home-page farm-page"><div class="crumb home-crumb"><button type="button" class="btn ghost" id="farm-back">‹ 返回生态舱</button><b class="home-name">太空种植园</b><span class="hint">' + farmN() + ' / ' + FARM_POS.length + ' 块田</span></div>' +
      '<div class="base-stage" style="--home-backdrop:url(' + new URL(FARM_BG, document.baseURI).href + ')">' + room + farmSideHTML() + farmRightHTML(F) + sceneGoHTML('nursery') + '<button type="button" class="scene-go home-friends-btn" data-fpanel="friends" aria-haspopup="dialog"><span class="sg-ic" aria-hidden="true">👥</span>好友种植园</button></div></div>' +
      (ex.fpanel ? farmPanelHTML(ex.fpanel) : '');
    farmHelperTick(F);
    clearInterval(ex.farmTick);
    ex.farmTick = setInterval(function () {
      if (page !== 'explore' || ex.view !== 'farm' || !$('farm-room')) { clearInterval(ex.farmTick); return; }
      var F2 = farm(), flip = false;
      F2.plots.forEach(function (p, i) {
        if (!p || i >= farmN()) return;
        var el = document.querySelector('[data-fpclock="' + i + '"]'), w = document.querySelector('#farm-room .fp[data-fp="' + i + '"]');
        if (farmReady(p)) { if (w && !w.classList.contains('fp-ready')) { w.outerHTML = farmPlotHTML(i, F2); flip = true; } }
        else if (el) el.textContent = farmClock(p);
        if (w && w.isConnected) {
          var bubbles = w.querySelector('.fp-care'), state = farmBubbleState(p);
          if (bubbles && +bubbles.dataset.fcareState !== state) bubbles.outerHTML = farmBubbles(p, i, state);
        }
      });
      farmHelperTick(F2);
      var go = $('pg-explore').querySelector('[data-gonursery]');
      if (go && !!go.querySelector('.sg-dot') !== dotHatch()) go.outerHTML = sceneGoHTML('nursery');
      if (flip) farmSideRefresh();
      farmCarePanelTick(F2);
    }, 1000);
  }
  // 只更新改动的那几块田和左边菜单，不整页重画
  function farmRefresh(list) {
    var room = $('pg-explore').querySelector('.farm-room');
    if (page !== 'explore' || ex.view !== 'farm' || !room) return;
    var F = farm();
    (list || FARM_POS.map(function (P, i) { return i; })).forEach(function (i) { var w = room.querySelector('.fp[data-fp="' + i + '"]'); if (w) w.outerHTML = farmPlotHTML(i, F); });
    var helpers = room.querySelector('.farm-helpers');
    GROW.FARM_JOBS.forEach(function (job) {
      var current = helpers.querySelector('[data-farm-agent="' + job + '"]'), art = farmHelper(F, job);
      if (current && (current.dataset.farmIdentity || '') === farmHelperKey(art)) return;
      var html = farmHelperFigure(job, art, F);
      if (current) current.outerHTML = html;
      else if (html) helpers.insertAdjacentHTML('beforeend', html);
    });
    var right = document.querySelector('#pg-explore .farm-page .estate-right'); if (right) right.outerHTML = farmRightHTML(F);
    farmHelperTick(F);
    farmSideRefresh();
    var hn = document.querySelector('#pg-explore .crumb .hint'); if (hn) hn.textContent = farmN() + ' / ' + FARM_POS.length + ' 块田';
  }
  function farmSideRefresh() { var sd = document.querySelector('#pg-explore .farm-side'); if (sd) sd.outerHTML = farmSideHTML(); }
  var farmMigrating = false, farmRetryAt = 0;
  function farmSyncHelpers() {
    var helper = acc && acc.farm && acc.farm.assist, now = Date.now();
    if (!ready() || !helper || farmMigrating || ex.farmBatch || ex.fcareBusy || now < farmRetryAt || !$('battle').hidden || ex.fighting) return;
    var inGarden = page === 'explore' && ex.view === 'farm';
    var collect = !!GROW.farmJob(acc.farm, 'harvest') && GROW.farmHarvestTargets(acc, GROW.farmView(acc, now), now).length > 0;
    var tend = inGarden && (!helper.garden || GROW.farmCanSupply(acc, now, 'sow') || GROW.farmCanSupply(acc, now, 'fertilize'));
    if (!collect && !tend) return;
    farmMigrating = true;
    txRun('farm', { a:'care' }, function (res) {
      farmMigrating = false; farmRefresh(); renderRes(); navDots();
      if (page === 'explore' && ex.view === 'farm') farmWorked(res);
      if (res.harvested.length && page === 'items' && !ui.itSel && ui.itTab !== 'wardrobe') renderItems();
    }, function () { farmMigrating = false; farmRetryAt = Date.now() + 5000; });
  }
  setInterval(function () { if (!document.hidden) farmSyncHelpers(); }, 1500);
  function farmHelperTick(F) {
    var now = Date.now();
    document.querySelectorAll('#pg-explore [data-fhelper-energy]').forEach(function (el) {
      var energy = GROW.farmEnergy(F, mon(+el.dataset.fhelperEnergy), now);
      updateEstateEnergy(el, energy);
    });
    document.querySelectorAll('#pg-explore [data-farm-status]').forEach(function (b) {
      var job = b.dataset.farmStatus, slot = GROW.farmJob(F, job), m = slot && mon(slot.u);
      var energy = m ? GROW.farmEnergy(F, m, now) : null, status = estateStaffStatus(energy), label = b.querySelector('small');
      if (label.textContent !== status) label.textContent = status;
      var fatigue = energy === 0 ? 'empty' : energy != null && energy < 20 ? 'low' : '';
      if (b.dataset.fatigue !== fatigue) b.dataset.fatigue = fatigue;
      var title = FARM_JOB_NAME[job] + ' · ' + status;
      if (b.title !== title) { b.title = title; b.setAttribute('aria-label', title); }
    });
  }
  function farmWorked(res) {
    var worked = res.worked || {};
    Object.keys(worked).forEach(function (job) {
      var el = $('pg-explore').querySelector('.estate-walker[data-farm-agent="' + job + '"]');
      if (el && el.querySelector('[data-fhelper-energy="' + worked[job] + '"]')) estateWork(el, job);
    });
    if (res.harvested && res.harvested.length) {
      if (ex.fpanel && ex.fpanel.indexOf('crop:') === 0 && !farm().plots[+ex.fpanel.slice(5)]) farmPanel(null);
      toast('代理' + farmHarvestSummary(res.harvested));
    }
  }
  /* 种植园的弹窗：sow:i 给一块田选种子；sowall 一键种植；shop 种植商店；stock 种植仓库 */
  function farmPanel(k) {
    ex.fpanel = k || null;
    var old = document.querySelector('#pg-explore .bp-dlg'), top = old ? old.scrollTop : 0, h = k ? farmPanelHTML(k) : '';
    if (old) old.remove();
    if (h) { $('pg-explore').insertAdjacentHTML('beforeend', h); var d = document.querySelector('#pg-explore .bp-dlg'); if (d && old) d.scrollTop = top; }
  }
  function farmCropStatus(p, now) {
    var ready = GROW.farmReady(p, now), left = GROW.farmNextWater(p) - now;
    return {
      ready:ready,
      timer:ready ? '作物已成熟' : '距成熟 ' + farmTimeText(GROW.farmMatures(p) - now),
      hint:ready ? (p.fertilized ? '可以收获了。' : '收获前还可以施肥一次。') :
        left > 0 ? farmTimeText(left) + ' 后可浇水。' : '现在可以浇水。'
    };
  }
  function farmCarePanelTick(F) {
    var d = document.querySelector('#pg-explore [data-fcrop]'), now = Date.now();
    if (!d) return;
    var p = F.plots[+d.dataset.fcrop];
    if (!p) return;
    var state = farmCropStatus(p, now);
    d.querySelector('[data-fcrop-time]').textContent = state.timer;
    d.querySelector('[data-fcrop-water]').textContent = state.hint;
    d.querySelector('[data-reap]').disabled = !state.ready || !!ex.fcareBusy;
    d.querySelector('[data-fcrop-yield]').textContent = GROW.farmNet(p);
    d.querySelector('[data-fcrop-count]').textContent = p.waters || 0;
  }
  function farmPanelHTML(k) {
    var body = '', ttl = '', cls = '', owned = SEED_ORDER.filter(function (s0) { return acc.items[s0] > 0; });
    var seedBtn = function (attr, s0, extra) {
      var S = SEEDS[s0], amount = S.spread ? (S.yield - S.spread) + '–' + (S.yield + S.spread) : S.yield;
      return '<button type="button" class="fs-seed" ' + attr + '>' + H.itemIcon(s0) + '<span><b>' + esc(itemName(s0)) + '</b><small>持有 ' +
        (acc.items[s0] || 0) + ' 颗 · ' + growText(S.min) + '成熟，收获「' + esc(itemName(S.crop)) + '」×' + amount +
        (extra ? ' · ' + extra : '') + '</small></span></button>';
    };
    var noSeed = '<p class="hint">没有可以种的种子。药草种子、活力花种子、经验种子在种植商店用能量买；水稻种子在芙罗拉星击败野生精灵时有 10% 的概率掉落。</p><div class="soc-foot" style="justify-content:flex-start"><button type="button" class="btn primary" data-fpanel="shop">去种植商店</button></div>';
    if (k.indexOf('sow:') === 0) {
      var i = +k.slice(4), F = farm(); if (farmState(i, F) !== 'empty') return '';
      ttl = '田 ' + (i + 1) + ' · 种点什么？';
      body = owned.length ? '<div class="fs-list">' + owned.map(function (s0) { return seedBtn('data-fsow="' + i + '|' + s0 + '"', s0); }).join('') + '</div>' : noSeed;
    } else if (k.indexOf('crop:') === 0) {
      var j = +k.slice(5), crop = farm().plots[j];
      if (!crop) return '';
      var kind = SEEDS[crop.seed].crop, state = farmCropStatus(crop, Date.now()), fed = !!crop.fertilized, fertilizer = acc.items.fertilizer || 0;
      ttl = '田 ' + (j + 1) + ' · ' + itemName(kind);
      body = '<div class="farm-care" data-fcrop="' + j + '"><div class="farm-care-summary">' + H.itemIcon(kind) +
        '<div><b data-fcrop-time>' + state.timer + '</b><span>预计收获 ×<b data-fcrop-yield>' + GROW.farmNet(crop) + '</b>' +
        (fed ? ' · 已施肥（产量 +50%）' : '') + '</span></div></div><p class="hint"><span data-fcrop-water>' + state.hint +
        '</span> 已浇水 <b data-fcrop-count>' + (crop.waters || 0) + '</b> 次。每隔 ' + GROW.WATER.gap / 60000 +
        ' 分钟可浇一次，每次缩短 ' + GROW.WATER.boost / 60000 + ' 分钟。</p>' +
        '<div class="farm-care-actions">' +
        (!fed && !fertilizer ? '<button type="button" class="btn ghost" data-fpanel="shop">购买肥料</button>' : '') +
        '<button type="button" class="btn primary" data-reap="' + j + '"' + (state.ready ? '' : ' disabled') + '>收获</button></div></div>';
    } else if (k.indexOf('expand:') === 0) {
      var plotIndex = +k.slice(7);
      if (farmState(plotIndex, farm()) !== 'lock') return '';
      ttl = '扩建第 ' + (plotIndex + 1) + ' 块田';
      body = farmExpansion(plotIndex);
    } else if (k.indexOf('helper:') === 0) {
      var job = k.slice(7);
      if (!FARM_JOB_NAME[job]) return '';
      ttl = FARM_JOB_NAME[job];
      cls = ' estate-picker-box';
      body = farmHelperPanel(job);
    } else if (k === 'helperSeed') {
      ttl = '选择代理种植的种子';
      body = '<div class="fs-list">' + SEED_ORDER.map(function (s0) {
        return seedBtn('data-fhelper-pick-seed="' + s0 + '" aria-pressed="' + (s0 === ex.fhelperSeed) + '"', s0,
          GROW.SEED_SHOP.indexOf(s0) >= 0 ? '种植商店有售' : '野外掉落');
      }).join('') + '</div>';
    } else if (k === 'sowall') {
      var empty = farm().plots.filter(function (p, j) { return !p && j < farmN(); }).length;
      ttl = '一键种植';
      body = !empty ? '<p class="hint">没有空着的田。</p>' : owned.length ? '<p class="hint">把空着的 ' + empty + ' 块田都种上同一种种子（种子不够时能种几块种几块）。</p><div class="fs-list">' + owned.map(function (s0) { return seedBtn('data-fsowall="' + s0 + '"', s0, '能种 ' + Math.min(empty, acc.items[s0]) + ' 块'); }).join('') + '</div>' : noSeed;
    } else if (k === 'log') { ttl = '种植园动态'; body = window.HSSOCIAL && HSSOCIAL.farmBoard ? HSSOCIAL.farmBoard() : '<p class="hint">联网登录后可查看种植园动态。</p>'; }
    else if (k === 'friends') { ttl = '好友种植园'; cls = ' wide bp-friends'; body = window.HSSOCIAL && HSSOCIAL.friendFarms ? HSSOCIAL.friendFarms() : '<p class="hint">好友功能正在加载。</p>'; }
    else if (k === 'rules') { ttl = '偷菜规则'; body = farmRulesHTML(); }
    else if (k === 'shop') { ttl = '种植商店'; cls = ' wide trade-stock-dialog'; body = seedShopBody(); }
    else if (k === 'stock') {
      ttl = '种植仓库'; cls = ' wide trade-stock-dialog';
      body = tradeStock([['种子', SEED_ORDER], ['作物', CROP_ORDER], ['农用道具', ['fertilizer']]], function (key) {
        return tradeTile(key, 'data-fpanel="stock:' + key + '"');
      }, false);
    } else if (k.indexOf('stock:') === 0) {
      var key = k.slice(6), info = itemInfo(key);
      ttl = esc(itemName(key));
      body = '<div class="farm-care-summary">' + H.itemIcon(key) + '<b>持有 ×' + fmt(acc.items[key] || 0) + '</b></div>' +
        (info ? '<dl class="ib-info"><div><dt>简介</dt><dd>' + esc(info.intro) + '</dd></div><div><dt>用途</dt><dd>' +
          esc(info.use) + '</dd></div><div><dt>获得方式</dt><dd>' + esc(info.get) + '</dd></div></dl>' :
          '<p>' + esc((MATS[key] || {}).d || '') + '</p>');
    } else return '';
    return '<div class="soc-dlg bp-dlg"><div class="soc-box bp-box' + cls + '" role="dialog" aria-modal="true" aria-label="' + ttl + '"><span class="tape l"></span><span class="tape r"></span><h2>' + ttl + '</h2>' + body +
      '<div class="soc-foot">' + (k === 'helperSeed' ? '<button type="button" class="btn" data-fhelper-seed-back>返回代理种植</button>' :
        k.indexOf('stock:') === 0 ? '<button type="button" class="btn" data-fpanel="stock">返回种植仓库</button>' :
        '<button type="button" class="btn primary" data-bpx="1">关闭</button>') + '</div></div></div>';
  }
  function farmExpansion(i) {
    var cost = GROW.PLOT_PRICE[i - GROW.FARM_N], gems = GROW.PLOT_GEMS[i - GROW.FARM_N];
    var next = farmN(), affordable = acc.energy >= cost && (acc.items.g_core || 0) >= gems;
    function row(name, icon, n, have) {
      return '<li><span>' + H.itemIcon(icon) + name + '</span><b>' + fmt(n) + '</b><small>持有 ' + fmt(have) + '</small></li>';
    }
    return '<ul class="shop-costs farm-expand-costs">' + row('能量', 'energy', cost, acc.energy) +
      (gems ? row('圣晶石', 'g_core', gems, acc.items.g_core || 0) : '') + '</ul>' +
      (i !== next ? '<p class="hint">请先扩建第 ' + (next + 1) + ' 块田。</p>' : !affordable ? '<p class="hint red">扩建资源不足。</p>' : '') +
      '<button type="button" class="btn primary" data-fplot-expand="' + i + '"' + (i !== next || !affordable ? ' disabled' : '') + '>确认扩建</button>';
  }
  function farmExpand(b) {
    var i = +b.dataset.fplotExpand;
    if (b.disabled || i !== farmN()) return;
    b.disabled = true;
    txRun('seedShop', { k:'plot', from:i }, function (r) {
      renderRes();
      if (page === 'explore' && ex.view === 'farm') {
        if (ex.fpanel === 'expand:' + i) farmPanel(null);
        farmRefresh();
        var plot = $('pg-explore').querySelector('.fp-bub[data-fpi="' + i + '"]');
        if (plot) plot.focus({ preventScroll:true });
      }
      toast('已扩建第 ' + r.n + ' 块田。');
    }, function (err) {
      if (err) toast(err);
      if (ex.fpanel === 'expand:' + i && b.isConnected) farmPanel('expand:' + i);
    });
  }
  function estateChoices(active, block, getEnergy) {
    var now = Date.now();
    return acc.mons.filter(function (m) { return m.u !== active; }).map(function (m) {
      var energy = getEnergy(m, now), why = block(acc, m) || (!energy ? '精力已用完' : '');
      return { m:m, energy:energy, why:why };
    }).sort(function (a, b) { return Number(!!a.why) - Number(!!b.why) || b.energy - a.energy; });
  }
  function estateMonChoice(m, attrs, detail, disabled) {
    var f = form(m);
    return '<button type="button" class="fs-seed farm-helper"' + attrs + (disabled ? ' disabled' : '') +
      '><img class="it-ic" src="' + esc(f.img) + '" alt="" loading="lazy" decoding="async" draggable="false"><span><b>' + esc(f.name) + '</b><small>' + detail + '</small></span></button>';
  }
  function estateChoiceList(choices, attrs, describe) {
    if (!choices.length) return '<p class="hint">暂无其他精灵。</p>';
    return '<div class="estate-choice-scroll" tabindex="0" role="region" aria-label="选择精灵"><div class="fs-list farm-helper-list">' +
      choices.map(function (c) {
        return estateMonChoice(c.m, attrs(c.m), esc(describe(c)), !!c.why);
      }).join('') + '</div></div>';
  }
  function estateStaffDetail(c, describe) {
    var note = c.why || (describe && describe(c.m));
    return '精力 ' + c.energy + ' / ' + GROW.staffEnergyMax(c.m) + (note ? ' · ' + note : '');
  }
  function farmHelperPanel(job) {
    var F = farm(), slot = GROW.farmJob(F, job), active = slot ? slot.u : null, current = mon(active), art = current && form(current), now = Date.now();
    var choices = estateChoices(active, function (a, m) { return GROW.farmHelperBlock(a, m, job); },
      function (m, at) { return GROW.farmEnergy(F, m, at); });
    var seed = farmHelperSeed(slot);
    var note = {
      sow:'使用种植仓库里已有的种子给空田播种。用完后会暂停，补充种子即可继续。',
      water:'自动为到时间的作物浇水，和手动浇水共用间隔。',
      fertilize:'自动使用背包肥料，每株作物施一次。',
      harvest:'任意精灵都能派驻。自动收获已经成熟的作物，产出直接放进种植仓库。'
    }[job];
    function choice(u) { return ' data-fhelper="' + (u == null ? '' : u) + '" data-fhelper-job="' + job + '" data-fhelper-from="' + (active == null ? '' : active) + '"'; }
    return '<p class="hint">' + note + ' 每次消耗 1 精力，收回后每小时恢复 10。</p>' +
      '<div class="farm-helper-current">' + (art ? '<img class="it-ic" src="' + esc(art.img) + '" alt=""><div><b>' + esc(art.name) +
        '</b><small>精力 <span data-fhelper-energy="' + active + '">' + GROW.farmEnergy(F, current, now) + '</span> / ' + GROW.staffEnergyMax(current) + '</small></div>' +
        '<button type="button" class="btn"' + choice(null) + '>收回</button>' :
        '<span aria-hidden="true">＋</span><b>代理槽位空着</b>') + '</div>' +
      (job === 'sow' ? '<div class="farm-sow-settings"><button type="button" class="btn farm-seed-choice" data-fhelper-seed="' + seed + '" aria-haspopup="dialog">' +
        H.itemIcon(seed) + '<b>' + esc(itemName(seed)) + '</b><small>×' + (acc.items[seed] || 0) + '</small><span aria-hidden="true">›</span></button>' +
        (slot ? '<button type="button" class="btn"' + choice(active) + '>保存设置</button>' : '') + '</div>' : '') +
      estateChoiceList(choices, function (m) { return choice(m.u); }, estateStaffDetail);
  }
  function farmHelperSeed(slot) {
    return ex.fhelperSeed || (slot && slot.seed) || SEED_ORDER.find(function (k) { return acc.items[k] > 0; }) || SEED_ORDER[0];
  }
  (function () {
    var drag = null, suppress = null;
    document.addEventListener('pointerdown', function (e) {
      suppress = null;
      var el = e.target.closest('.estate-choice-scroll');
      if (el && e.pointerType === 'mouse' && e.button === 0 && el.scrollHeight > el.clientHeight) {
        drag = { el:el, id:e.pointerId, y:e.clientY, top:el.scrollTop, moved:false };
      }
    });
    document.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId || !drag.el.isConnected) return;
      var dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dy) > 5) {
        drag.moved = true;
        drag.el.setPointerCapture(e.pointerId);
      }
      if (drag.moved) { e.preventDefault(); drag.el.scrollTop = drag.top - dy; }
    });
    function end(e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.moved) suppress = drag.el;
      drag = null;
    }
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
    document.addEventListener('click', function (e) {
      if (e.detail && suppress && suppress.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); }
      suppress = null;
    }, true);
  })();
  function farmSeedBack() {
    farmPanel('helper:sow');
    var d = $('pg-explore').querySelector('.estate-choice-scroll');
    if (d) d.scrollTop = ex.fhelperScroll || 0;
    $('pg-explore').querySelector('[data-fhelper-seed]').focus({ preventScroll:true });
  }
  function farmPlotClick(i) {
    var st = farmState(i, farm());
    if (st === 'future') return;
    if (st === 'lock') { farmPanel('expand:' + i); return; }
    if (st === 'empty') { farmPanel('sow:' + i); return; }
    farmPanel('crop:' + i);
  }
  function farmCareAction(args, b) {
    if (ex.fcareBusy) return;
    var panel = ex.fpanel, p = farm().plots[args.i];
    if (p && args.t == null) args.t = p.t;
    b.disabled = ex.fcareBusy = true;
    txRun('farm', args, function (res) {
      ex.fcareBusy = false;
      renderRes();
      if (ex.view === 'farm') {
        farmRefresh();
        if (args.a === 'helper') ex.fhelperSeed = null;
        if (ex.fpanel === panel && panel) farmPanel(panel);
      }
      if (args.a === 'fertilize') toast('已施肥，预计收获 ×' + res.n + '。');
      if (args.a === 'water') toast('浇水完成，成熟时间缩短 ' + GROW.WATER.boost / 60000 + ' 分钟。');
      if (args.a === 'helper') toast(args.u == null ? '已收回代理精灵，开始恢复精力。' : '已安排 ' + form(mon(args.u)).name + ' 担任「' + FARM_JOB_NAME[args.job] + '」。');
      if (page === 'explore' && ex.view === 'farm') farmWorked(res);
    }, function (err) {
      ex.fcareBusy = b.disabled = false;
      if (err) toast(err);
    });
  }
  function farmPlant(i, seed) {
    var F = farm();
    if (i < 0 || i >= farmN() || F.plots[i] || !SEEDS[seed] || !(acc.items[seed] > 0)) return;
    txRun('farm', { a: 'plant', i: i, seed: seed }, function (res) {   // 走交易（grow.js）：种下的时间由服务器记
      renderRes();
      toast('在田 ' + (i + 1) + ' 种下了「' + itemName(seed) + '」，' + growText(SEEDS[seed].min) + '后可以收获。');
      if (ex.view === 'farm') { farmRefresh(); farmWorked(res); }
    });
  }
  function farmHarvest(i) {
    var F = farm(), p = F.plots[i];
    if (!p || !farmReady(p)) return;
    txRun('farm', { a: 'harvest', i: i, t:p.t }, function (res) {   // 走交易（grow.js）
      renderRes();
      var S0 = SEEDS[res.seed] || {};
      toast('收获了「' + itemName(res.crop) + '」×' + res.n + (res.doubled ? '（🍀 幸运翻倍）' : '') + '，' + (S0.back >= 1 ? '种子已退回。' : res.back ? '还掉落了 1 颗「' + itemName(res.seed) + '」！' : '这次没有掉落种子。'));
      if (ex.view === 'farm') {
        if (ex.fpanel === 'crop:' + i) farmPanel(null);
        farmRefresh();
        farmWorked(res);
        var w = document.querySelector('#farm-room .fp[data-fp="' + i + '"] .fp-soil'); if (w) { w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); }
      }
    });
  }
  function farmHarvestSummary(list) {
    var got = {}, seeds = {};
    list.forEach(function (res) {
      got[res.crop] = (got[res.crop] || 0) + res.n;
      if (res.back && SEEDS[res.seed].back < 1) seeds[res.seed] = (seeds[res.seed] || 0) + 1;
    });
    function labels(items) { return Object.keys(items).map(function (k) { return '「' + itemName(k) + '」×' + items[k]; }).join('、'); }
    var lucky = list.filter(function (res) { return res.doubled; }).length;
    return '收获了 ' + labels(got) + (Object.keys(seeds).length ? '，还掉落了 ' + labels(seeds) : '') +
      (lucky ? '。🍀 ' + lucky + ' 块田触发幸运翻倍' : '') + '。';
  }
  function farmBatch(seed) {
    if (ex.farmBatch) return;
    if (!seed && !farmReadyN()) { toast('还没有成熟的作物。'); return; }
    ex.farmBatch = true;
    var host = $('pg-explore'), wasInert = host.inert;
    host.inert = true; host.setAttribute('aria-busy', 'true');
    var loader = LOADER.show(seed ? '正在播种…' : '正在收获…', { delay:0 }).to(.8);
    function finish() { ex.farmBatch = false; host.inert = wasInert; host.removeAttribute('aria-busy'); }
    setTimeout(function () {
      txRun('farm', seed ? { a:'plantAll', seed:seed } : { a:'harvestAll' }, function (res) {
        loader.done(function () {
          finish(); renderRes();
          if (page === 'explore' && ex.view === 'farm') {
            if (seed && ex.fpanel === 'sowall') farmPanel(null);
            farmRefresh(); farmWorked(res);
          }
          toast(seed ? '种下了 ' + res.list.length + ' 块「' + itemName(seed) + '」，' + growText(SEEDS[seed].min) + '后可以收获。' : farmHarvestSummary(res.list));
        });
      }, function (err) { loader.close(); finish(); if (err) toast(err); });
    }, 0);
  }

  /* ---------- 种植商店（恩施 · 生态舱） ---------- */
  function seedShopBody() {
    var sell = ex.seedShopTab === 'sell';
    var tabs = '<nav class="ib-tabs" aria-label="种植商店">' + [['buy','购买'], ['sell','收购']].map(function (tab) {
      var on = sell === (tab[0] === 'sell');
      return '<button type="button" class="ib-tab' + (on ? ' on' : '') + '" data-seedshop-tab="' + tab[0] + '" aria-pressed="' + on + '">' + tab[1] + '</button>';
    }).join('') + '</nav>';
    if (sell) return tradeStock([['收购作物', GROW.FARM_BUYBACK]], function (k) {
      return tradeTile(k, shopTileAction('seedSell', k), '每个 ' + GROW.FARM_BUYBACK_PRICE + ' 能量');
    }, true, tabs);
    return tradeStock([['种子', GROW.SEED_SHOP], ['农用道具', ['fertilizer']]], function (k) {
      var price = k === 'fertilizer' ? fmt(GROW.FERTILIZER.price) + ' 能量 / ' + GROW.FERTILIZER.size + ' 个' : GROW.SEED_PRICE + ' 能量';
      return tradeTile(k, shopTileAction('seed', k), price);
    }, true, tabs);
  }
  function renderSeedShop() {
    renderTradePage('恩施 · 种植商店', '<button type="button" class="btn ghost" id="farm-back">‹ 返回生态舱</button>',
      seedShopBody(), '<button type="button" class="btn" data-farm="1">太空种植园</button>');
  }
  function seedShopRefresh() {
    if (page !== 'explore') return;
    if (ex.view === 'farm') { if (ex.fpanel === 'shop') farmPanel('shop'); farmRefresh(); }
    else if (ex.view === 'seedshop') renderSeedShop();
  }

  /* ---------- 茶室（家园）：自定义名字，安排精灵在舱里休息 ---------- */
  var HOME_BASE = 3, HOME_POS = [[20, 88], [47, 84], [73, 70], [34, 66], [60, 60], [88, 92], [8, 70]], HOME_CAP_H = 24;
  // 茶室能同时展示几只：基础 3 只，茶室商店的「茶室精灵容量 +1」每买一次多 1 只（最多买 4 次）
  function homeMax() { return HOME_BASE + Math.min(4, (acc && acc.home && acc.home.cap) || 0); }
  /* 茶室音乐：自己和来拜访的船员在茶室里都会听到（曲子见 js/ui/audio.js）
   * 大厅（默认，和陆羽茶室大厅一样）和地球一开始就有；芙罗拉星是击败普通难度荒芜的奖励 */
  var HOME_BGM = [
    { k: 'base', n: HSTRACK('base'), d: '默认' },   // 2026-11-01：基地默认音乐换成 Base，「大厅」从基地音乐里移除（选过大厅的自动换成基地）
    { k: 'earth', n: HSTRACK('earth'), d: '自动解锁' },
    { k: 'floraGrass', n: HSTRACK('floraGrass'), d: '芙罗拉星挑战路线累计 30 颗星后领取', own: function () { return chalGot(30); } },
    { k: 'floraForest', n: HSTRACK('floraForest'), d: '芙罗拉星挑战路线累计 60 颗星后领取', own: function () { return chalGot(60); } },
    { k: 'floraFallen', n: HSTRACK('floraFallen'), d: '芙罗拉星挑战路线累计 90 颗星后领取', own: function () { return chalGot(90); } },
    { k: 'kbSurface', n: HSTRACK('kbSurface'), d: '坎伯兰星挑战路线累计 30 颗星后领取', own: function () { return chalGot(30, 'kamble'); } },
    { k: 'kbShallow', n: HSTRACK('kbShallow'), d: '坎伯兰星挑战路线累计 60 颗星后领取', own: function () { return chalGot(60, 'kamble'); } },
    { k: 'kbDeep', n: HSTRACK('kbDeep'), d: '坎伯兰星挑战路线累计 90 颗星后领取', own: function () { return chalGot(90, 'kamble'); } }
  ];
  function bgmName(k) { var b = HOME_BGM.filter(function (x) { return x.k === k; })[0]; return b ? b.n : k; }
  function bgmOwned(k) { var b = HOME_BGM.filter(function (x) { return x.k === k; })[0]; return !!b && (!b.own || b.own()); }
  function homeBgm() { var k = acc && acc.home && acc.home.bgm; return k && bgmOwned(k) ? k : 'base'; }
  // 茶室音乐（2026-10-17 改成一个按钮）：点开后列出所有已解锁的曲目，点一首就换上
  function openBgmPicker() {
    var old = $('bgm-dlg'); if (old) old.remove();
    var cur = homeBgm(), own = HOME_BGM.filter(function (b) { return bgmOwned(b.k); }), lock = HOME_BGM.length - own.length;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'bgm-dlg';
    d.innerHTML = '<div class="soc-box bgm-box" role="dialog" aria-modal="true" aria-label="茶室音乐"><span class="tape l"></span><span class="tape r"></span><h2>茶室音乐</h2><p class="hint">选一首放在你的茶室里，来拜访的船员也会听到。</p>' +
      '<ul class="bgm-list">' + own.map(function (b) { var on = b.k === cur; return '<li><button type="button" class="bgm-it' + (on ? ' on' : '') + '" data-bgmset="' + b.k + '" aria-pressed="' + on + '"><span class="bgm-ic" aria-hidden="true">' + (on ? '▶' : '♪') + '</span><b>' + esc(b.n) + '</b><small>' + esc(on ? '正在播放' : b.d) + '</small></button></li>'; }).join('') + '</ul>' +
      (lock ? '<p class="hint">还有 ' + lock + ' 首曲目没有解锁。</p>' : '') +
      '<div class="soc-foot"><button type="button" class="btn primary" data-bgmx="1">关闭</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-bgmset]');
      if (b && bgmOwned(b.dataset.bgmset)) { home().bgm = b.dataset.bgmset; save(); bgmScene(); d.remove(); renderExplore(); toast('茶室音乐换成了「' + bgmName(b.dataset.bgmset) + '」，来拜访的船员也会听到。'); return; }
      if (e.target === d || e.target.closest('[data-bgmx]')) d.remove();
    });
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-bgmopen]')) openBgmPicker(); });
  function homeBgmBar() {
    var cur = homeBgm(), n = HOME_BGM.filter(function (b) { return bgmOwned(b.k); }).length;
    return '<div class="hm-bgm"><b>基地音乐</b><button type="button" class="btn bgm-btn" data-bgmopen="1"><span aria-hidden="true">♪</span> ' + esc(bgmName(cur)) + ' <small>（已解锁 ' + n + ' 首）</small></button><span class="hint">你和来拜访的船员在基地里都会听到。</span></div>';
  }
  var CAP_PRICE = TX.D.CAP_PRICE;
  // 展示经验：每小时 30 + LV × 6 点，按分钟累计，最多累计 24 小时（离线也照样计时）
  function homeRate(m) { return 30 + m.lv * 6; }
  function homeMins(x) { return Math.max(0, Math.min(HOME_CAP_H * 60, Math.floor((Date.now() - x.t) / 60000))); }
  function homeExp(x) { var m = mon(x.u); return m ? GROW.homeNet(x, m, Date.now(), GROW.homeWatch(acc)) : 0; }
  function durText(min) { var h = Math.floor(min / 60), mm = min % 60; return (h ? h + ' 小时 ' : '') + mm + ' 分钟'; }
  function homeTag(x) { var m = mon(x.u), f = form(m), min = homeMins(x); return esc(f.name) + ' · LV' + m.lv + '<small>已展示 ' + durText(min) + (min >= HOME_CAP_H * 60 ? '（已满）' : '') + ' · 经验 +' + fmt(homeExp(x)) + (x.st ? '（被偷走 ' + fmt(x.st) + '）' : '') + '</small>'; }
  // 2026-11-03：训练满 1 小时的精灵头上冒气泡，点一下收获经验、重新开始计时（经验最多算 24 小时）
  function homeFull(x) { return homeMins(x) >= 60; }
  function homeReadyBub(x) { return '<button type="button" class="hm-ready" data-hreap="' + x.u + '" title="点一下收获经验并重新开始计时" aria-label="收获 ' + esc(form(mon(x.u)).name) + ' 的训练经验"><img src="images/items/exp.png" alt="">+' + fmt(homeExp(x)) + '</button>'; }
  function homeReap(u, el) {
    if (el) el.disabled = true;
    txRun('home', { a: 'reap', u: u }, function (res) {
      var m = mon(u), msg = res.g ? gainMsg(res.g) : null;
      dailyNote('home');   // 进度由交易加（grow.js）
      renderRes();
      homeReapRefresh([u]);
      var dl = document.querySelector('#pg-explore .bp-dlg'); if (dl && ex.bpanel) { var ph = basePanelHTML(ex.bpanel), top = dl.scrollTop; if (ph) { dl.outerHTML = ph; var d2 = document.querySelector('#pg-explore .bp-dlg'); if (d2) d2.scrollTop = top; } }
      toast(form(m).name + ' 训练了 ' + durText(res.min) + '，收获了经验，重新开始计时。' + (msg || ''));
    }, function (err) { if (el) el.disabled = false; if (err) toast(err); });
  }
  function homeReapRefresh(units) {
    if (ex.view !== 'home') return;
    units.forEach(function (u) {
      var f = document.querySelector('.home-room .hm-fig[data-hu="' + u + '"]'), m = mon(u);
      if (!f || !m) return;
      var bub = f.querySelector('.hm-ready'); if (bub) bub.remove();
      var im = f.querySelector('.hm-poke img'), fm = form(m);
      if (im && im.getAttribute('src') !== fm.img) im.src = fm.img;
      f.classList.remove('hop'); void f.offsetWidth; f.classList.add('hop');
    });
    home().mons.forEach(function (x, i) {
      var t = document.querySelector('[data-htag="' + i + '"]'); if (t) t.innerHTML = homeTag(x);
    });
    homeReapBadge();
  }
  function homeReapAll(el) {
    if (!home().mons.some(homeFull)) { toast('展示满 1 小时后就可以收获经验。'); return; }
    el.disabled = true;
    txRun('home', { a:'reapAll' }, function (res) {
      el.disabled = false;
      var total = 0, leveled = [];
      res.list.forEach(function (x) {
        if (!x.g) return;
        total += x.g.amt;
        if (x.g.lv1 > x.g.lv0) { gainMsg(x.g); leveled.push(x.g.name1 + ' LV' + x.g.lv1); }
      });
      dailyNote('home');
      renderRes();
      homeReapRefresh(res.list.map(function (x) { return x.u; }));
      toast('已收获 ' + res.list.length + ' 只精灵的训练经验，共 ' + fmt(total) + ' 点。' +
        (leveled.length ? ' 升级：' + leveled.join('、') + '。' : ''));
    }, function (err) { el.disabled = false; if (err) toast(err); });
  }
  function homeReapBadge() {
    var b = document.querySelector('#pg-explore [data-hreapall]');
    if (!b) return;
    var n = home().mons.filter(homeFull).length, info = b.querySelector('small'), badge = b.querySelector('.bs-badge');
    info.textContent = n ? n + ' 只可收获' : '还没有可收获的经验';
    if (badge && !n) badge.remove();
    else if (badge) badge.textContent = n;
    else if (n) b.querySelector('.bs-ic').insertAdjacentHTML('beforeend', '<i class="bs-badge">' + n + '</i>');
  }
  /* 家园里的精灵走来走去（自己的茶室、拜访别人的茶室、朋友的房间都用 .home-room .hm-fig）：
   * 和野外一样，每只围着自己的位置慢慢绕小圈，往左走时转身；离得近的排在前面 */
  var estateReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  setInterval(function () {
    var figs = document.querySelectorAll('.home-room .hm-fig'); if (!figs.length) return;
    var now = performance.now() / 1000;
    Array.prototype.forEach.call(figs, function (f) {
      var D = f.dataset, room = f.closest('.home-room'), roomKey = room.dataset.terrainRoom, path = D.walkX != null;
      var flying = SCENE_MOTION.flies(D.csid, +D.cst || 0);
      D.locomotion = flying ? 'air' : 'ground';
      var solids = flying ? [] : Array.prototype.map.call(room.querySelectorAll('.bdeco:not(.wall)'), function (d) {
        var w = parseFloat(d.style.width) || 6; return { x: parseFloat(d.style.left) || 0, y: (parseFloat(d.style.top) || 0) - w * 0.12, rx: w * 0.5, ry: w * 0.28 };
      });
      if (!D.hx) { D.hx = parseFloat(f.style.left) || 50; D.hy = parseFloat(f.style.top) || 80; D.ph = Math.random() * 6.283; D.sp = 0.22 + Math.random() * 0.22; D.px = D.hx; }
      if (path && estateReduceMotion.matches) return;
      var rx = path ? +D.walkX : 9, ry = path ? +D.walkY : 4, t = now * +D.sp + +D.ph;
      var x = Math.max(8, Math.min(92, +D.hx + Math.cos(t) * rx)), y = Math.max(45, Math.min(96, +D.hy + Math.sin(t * 0.85) * ry));
      var fw = parseFloat(f.style.getPropertyValue('--fw')) || 6;
      solids.forEach(function (c) {
        var rx = c.rx + fw * 0.3, ry = c.ry + fw * 0.15, dx = (x - c.x) / rx, dy = (y - c.y) / ry, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < 1) { if (dd < 0.001) { dx = 1; dy = 0; dd = 1; } x = c.x + dx / dd * rx; y = c.y + dy / dd * ry; }
      });
      x = Math.max(4, Math.min(96, x)); y = Math.max(40, Math.min(99, y));
      if (!flying && !path) {
        if (roomKey) { var q = baseSnap(roomKey, 'floor', x, y); x = q[0]; y = q[1]; }
        else { y = Math.max(SCENE_MOTION.floor('tea_p', x), y); }
      }
      f.style.left = x.toFixed(2) + '%'; f.style.top = y.toFixed(2) + '%'; f.style.zIndex = Math.round(y);
      if (x > +D.px + 0.005) f.classList.remove('flip'); else if (x < +D.px - 0.005) f.classList.add('flip');
      D.px = x;
    });
  }, 50);
  /* 温泉里的精灵：在水面上左右漂，往左漂时转身（上下起伏和摇晃交给 CSS 的 spaFloat） */
  setInterval(function () {
    var fl = document.querySelectorAll('.spa-hall .spa-float'); if (!fl.length) return;
    var now = performance.now() / 1000;
    Array.prototype.forEach.call(fl, function (f) {
      var D = f.dataset;
      if (!D.ph) { D.ph = Math.random() * 6.283; D.sp = 0.12 + Math.random() * 0.12; D.px = D.hx; }
      var x = +D.hx + Math.sin(now * +D.sp + +D.ph) * 5;
      x = +D.hx < 50 ? Math.max(5, Math.min(37, x)) : Math.max(63, Math.min(95, x));   // 不往中间漂，免得被主角挡住
      f.style.left = x.toFixed(2) + '%';
      if (x > +D.px + 0.002) f.classList.remove('flip'); else if (x < +D.px - 0.002) f.classList.add('flip');
      D.px = x;
    });
  }, 50);
  /* 精灵的悄悄话：拿到精灵翻译器后，野外、温泉、茶室里走动的精灵偶尔冒一个气泡（台词见 js/data/chatter.js） */
  function hasTrans() { return !!(acc && ((acc.items && acc.items.trans > 0) || prog('flora2').done)); }
  function chatLine(sid, st, ctx) {
    if (ctx === 'mia') return pickOne(CHATTER_MIA);
    var C = (typeof CHATTER !== 'undefined' && CHATTER[sid]) || {}, own = (C.all || []).concat(C[ctx] || [], (C.stage && C.stage[st]) || [], C[ctx + '_' + st] || []);
    var gen = (typeof CHATTER_GEN !== 'undefined' && CHATTER_GEN[ctx]) || [];
    return own.length && (Math.random() < 0.75 || !gen.length) ? pickOne(own) : gen.length ? pickOne(gen) : '';
  }
  function monChatBubble(el, text) {
    var b = document.createElement('span'); b.className = 'chat-bub'; b.textContent = text; b.setAttribute('aria-hidden', 'true');
    el.appendChild(b);
    var box = el.closest('.wf-scene, .spa-hall, .home-room'), pr = box && box.getBoundingClientRect(), br = b.getBoundingClientRect();
    if (pr) {
      if (el.classList.contains('estate-walker')) {
        var staff = box.parentElement.querySelector('.nursery-arrange'), control = staff && staff.getBoundingClientRect();
        if (control && br.right > control.left && br.left < control.right && br.bottom > control.top && br.top < control.bottom) {
          b.style.marginBottom = (br.bottom - control.top + 6) + 'px';
          br = b.getBoundingClientRect();
        }
        if (br.top < pr.top + 6) {
          b.classList.add('estate-chat-below');
          br = b.getBoundingClientRect();
          if (br.bottom > pr.bottom - 6) b.style.marginTop = (pr.bottom - 6 - br.bottom) + 'px';
        }
      }
      var dx = br.left < pr.left + 6 ? pr.left + 6 - br.left : br.right > pr.right - 6 ? pr.right - 6 - br.right : 0;
      if (dx) { b.style.marginLeft = dx + 'px'; b.style.setProperty('--tail', (-dx) + 'px'); }
    }
    setTimeout(function () { b.classList.add('out'); setTimeout(function () { b.remove(); }, 400); }, 3200 + text.length * 90);
    return b;
  }
  var estateNextTalk = 0;
  function estateJob(el) { return el.dataset.farmAgent || (el.classList.contains('nursery-keeper') ? 'nurse' : 'smelt'); }
  function estateIdleTalk(el) {
    var job = estateJob(el), now = Date.now();
    if (job === 'smelt') {
      return GROW.forgeState(acc).jobs.some(function (j) { return j.from <= now && now < j.until; }) ? job : 'smeltIdle';
    }
    if (job === 'nurse') {
      return nursery().slots.some(function (slot) { return slot && GROW.hatchLeft(acc, slot, now) > 0; }) ? job : 'nurseIdle';
    }
    return 'gardenIdle';
  }
  function estateSpeak(el, kind) {
    var now = Date.now();
    if (!el || !el.offsetParent || document.hidden || now < estateNextTalk || el.querySelector('.chat-bub')) return;
    var value = el.querySelector('[data-estate-energy]');
    if (!value) return;
    var energy = +value.textContent;
    kind = energy === 0 ? 'tired' : energy < 20 ? 'low' : kind;
    var lines = ESTATE_CHATTER[kind], index = Math.floor(Math.random() * lines.length);
    if (el.dataset.estateLine === lines[index]) index = (index + 1) % lines.length;
    el.dataset.estateLine = lines[index];
    estateNextTalk = now + 7000;
    monChatBubble(el, lines[index]);
  }
  function estateWork(el, job) {
    if (Math.random() < .24) estateSpeak(el, job);
  }
  setInterval(function () {
    if (document.hidden || !ready()) return;
    if (page === 'explore' && Date.now() >= estateNextTalk && Math.random() < .08) {
      var workers = $('pg-explore').querySelectorAll('.estate-walker');
      if (workers.length) {
        var worker = pickOne(workers);
        estateSpeak(worker, estateIdleTalk(worker));
      }
    }
    if (typeof CHATTER === 'undefined' || !hasTrans()) return;
    var els = document.querySelectorAll('[data-cctx]'); if (!els.length) return;
    var talking = document.querySelectorAll('.chat-bub').length;
    Array.prototype.forEach.call(els, function (el) {
      if (talking >= 2 || el.querySelector('.chat-bub, .hm-ready') || !el.offsetParent || el.classList.contains('wf-out')) return;
      if (Math.random() > 0.05) return;
      var t = chatLine(el.dataset.csid, +el.dataset.cst || 0, el.dataset.cctx); if (!t) return;
      monChatBubble(el, t); talking++;
    });
  }, 1500);
  function renderHome() {
    var H = home();
    clearInterval(ex.homeTick);
    ex.homeTick = setInterval(function () {
      if (ex.view !== 'home' || !document.querySelector('.home-room')) { clearInterval(ex.homeTick); return; }
      var sg = document.querySelector('#pg-explore .scene-go[data-gofarm]'); if (sg) { var hasDot = !!sg.querySelector('.sg-dot'), want = farmReadyN() > 0; if (hasDot !== want) sg.outerHTML = sceneGoHTML('farm'); }   // 种植园有成熟的作物：亮红点
      H.mons.forEach(function (x, i) {
        var t = document.querySelector('[data-htag="' + i + '"]'); if (t) t.innerHTML = homeTag(x);
        var f = document.querySelector('.home-room .hm-fig[data-hu="' + x.u + '"]');
        if (f && homeFull(x) && !f.querySelector('.hm-ready') && !document.querySelector('.base-stage.editing')) f.insertAdjacentHTML('afterbegin', homeReadyBub(x));
      });
      homeReapBadge();
    }, 20000);
    var E0 = ex.baseEdit, LY = E0 || baseLayout();
    var roomBg = new URL((BASE_UI[LY.room] || BASE_UI.r1).img, document.baseURI).href;
    // 2026-10-31：基地里的精灵只显示精灵本身；鼠标悬停看基本信息；点击是摸摸（2026-11-01 改回，面板在「精灵展示」里看）
    var figs = H.mons.map(function (x, i) {
      var m = mon(x.u), f = form(m), p = baseMonPos(LY.room, GROW.homeSlots(acc).indexOf(x));
      return '<div class="hm-fig' + (H.mons.length > 3 ? ' many' : '') + '" data-csid="' + m.sid + '" data-cst="' + (f.stage || 0) + '" data-cctx="home" data-hu="' + m.u + '" style="left:' + p[0] + '%;top:' + p[1] + '%;--fw:' + baseFigW(m.sid, f.stage, LY.room, p[1]) + '">' + (homeFull(x) && !E0 ? homeReadyBub(x) : '') + '<button type="button" class="hm-poke" data-hpoke="1" aria-label="摸摸' + esc(f.name) + '"><img src="' + f.img + '" alt=""></button><span class="hm-tip" data-htag="' + i + '">' + homeTag(x) + '</span></div>';
    }).join('');
    var title = ex.homeEdit
      ? '<form class="home-edit" onsubmit="return false"><input id="home-name" maxlength="10" value="' + esc(H.name || '我的基地') + '" aria-label="基地名字"><button type="button" class="btn primary" id="home-ok">保存</button><button type="button" class="btn ghost" id="home-cancel">取消</button><span class="hint">最多 10 个字</span></form>'
      : '<b class="home-name">' + esc(H.name || '我的基地') + '</b><button type="button" class="btn ghost" id="home-rn">改名</button>';
    var dl0 = document.querySelector('.bp-dlg'), dlTop = dl0 ? dl0.scrollTop : 0, pan = ex.bpanel ? basePanelHTML(ex.bpanel) : '';
    if (!pan) ex.bpanel = null;
    $('pg-explore').innerHTML = '<div class="home-page">' +
      '<div class="crumb home-crumb"><button type="button" class="btn ghost" id="home-back">‹ 返回大厅</button>' + title + '</div>' +
      '<div class="base-stage' + (E0 ? ' editing' : '') + '" style="--home-backdrop:url(' + roomBg + ')">' + baseRoomHTML(LY, figs + (H.mons.length || E0 ? '' : '<p class="home-empty">基地里空荡荡的。点「精灵展示」放几只精灵出来，或者点「基地编辑」摆上摆件吧。</p>'), E0) +
        (E0 ? '' : baseSideHTML() + estateRight('hs-base-display-hide', '基地展示菜单', '<button type="button" class="bs-it" data-bpanel="mons" aria-label="精灵展示"><span class="bs-ic" aria-hidden="true">🐾</span><span class="bs-t"><b>精灵展示</b><small>' + H.mons.length + ' / ' + homeMax() + ' 只</small></span></button>') + sceneGoHTML('farm') + '<button type="button" class="scene-go home-friends-btn" data-bpanel="friends" aria-haspopup="dialog"><span class="sg-ic" aria-hidden="true">👥</span>好友基地</button>') + '</div>' +
      (E0 ? baseEditBar() : '') + '</div>' + pan;
    var dl1 = document.querySelector('.bp-dlg'); if (dl1 && dl0) dl1.scrollTop = dlTop;
  }
  // 基地画面左边悬停的入口（2026-10-31，参考飞船终端舰体图右边的入口）
  function baseOnline() { var SO = window.HSSOCIAL; return !!(SO && SO.homeBoard && (!SO.online || SO.online())); }
  function baseSideHTML() {
    var H = home(), SO = window.HSSOCIAL, nNew = baseOnline() && SO.homeNew ? SO.homeNew() : 0;
    var nReady = H.mons.filter(homeFull).length;
    var it = function (attr, ic, t, sub, badge) { return '<button type="button" class="bs-it" ' + attr + ' title="' + t + '"><span class="bs-ic" aria-hidden="true">' + ic + (badge ? '<i class="bs-badge">' + badge + '</i>' : '') + '</span><span class="bs-t"><b>' + t + '</b>' + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></button>'; };
    var hid = false; try { hid = localStorage.getItem('hs-bside-hide') === '1'; } catch (e) {}
    return '<div class="base-side' + (hid ? ' hid' : '') + '"><button type="button" class="bs-tog" data-bstog="1" aria-label="' + (hid ? '展开' : '收起') + '基地菜单" title="' + (hid ? '展开' : '收起') + '"><span aria-hidden="true">◀</span></button><div class="bs-list">' +
      (baseOnline() ? it('data-bpanel="log"', '📰', '基地动态', nNew ? nNew + ' 条新动态' : '谁来过', nNew) + it('data-bpanel="msg"', '💬', '留言板', '船员的留言') : '') +
      it('data-bgmopen="1"', '♪', '基地音乐', bgmName(homeBgm())) +
      it('data-hreapall="1"', '🧺', '一键收获经验', nReady ? nReady + ' 只可收获' : '还没有可收获的经验', nReady) +
      it('data-bedit="1"', '✎', '基地编辑', '房型和摆件') +
      it('data-bpanel="shop"', '🛍', '基地商城', '能量 ' + fmt(acc.energy)) + '</div></div>';
  }
  function basePanelHTML(k) {
    var body = '', cls = '', ttl = '';
    var close = '<button type="button" class="btn ' + (k === 'homePick' ? 'ghost' : 'primary') + '" data-bpx="1">关闭</button>';
    if (k === 'log' || k === 'msg') { if (!baseOnline()) return ''; ttl = k === 'log' ? '基地动态' : '留言板'; body = HSSOCIAL.homeBoard(null, k); }
    else if (k === 'mons') { ttl = '精灵展示'; cls = ' wide'; body = baseMonsBody(); }
    else if (k === 'homePick') { ttl = '选择精灵'; cls = ' estate-picker-box'; body = baseMonPickerBody(close); }
    else if (k === 'shop') { ttl = '基地商城'; cls = ' wide'; body = baseShopBody(); }
    else if (k === 'friends') { ttl = '好友基地'; cls = ' wide bp-friends'; body = window.HSSOCIAL && HSSOCIAL.friendBases ? HSSOCIAL.friendBases() : '<p class="hint">好友功能正在加载，请稍后重试。</p>'; }
    else if (k.indexOf('mon:') === 0) { cls = ' bp-mon'; body = baseMonBody(+k.slice(4)); if (!body) return ''; }
    else if (k === 'mm') { cls = ' mm-box'; body = mmPortraitBody(); }
    else return '';
    return '<div class="soc-dlg bp-dlg"><div class="soc-box bp-box' + cls + '" role="dialog" aria-modal="true"' + (ttl ? ' aria-label="' + ttl + '"' : '') + '><span class="tape l"></span><span class="tape r"></span>' + (ttl ? '<h2>' + ttl + '</h2>' : '') + body +
      (k === 'homePick' ? '' : '<div class="soc-foot">' + close + '</div>') + '</div></div>';
  }
  // 精灵展示面板：按槽位放出、切换和收回精灵。
  function baseMonsBody() {
    var slots = GROW.homeSlots(acc);
    var watch = GROW.homeWatch(acc);
    return '<p class="hint">展示中 ' + home().mons.length + ' / ' + slots.length + ' 只' + (watch ? ' · 全场监督加成 +' + watch * 10 + '%' : '') +
      '</p><div class="home-slot-grid" style="--home-slot-cols:' + Math.min(4, slots.length) + '">' + slots.map(function (x, i) {
      var m = x && mon(x.u), f = m && form(m);
      return '<article class="home-slot" data-home-slot="' + i + '"><b class="home-slot-no">槽位 ' + (i + 1) + '</b>' + (m ?
        '<button type="button" class="home-slot-mon" data-hmon="' + m.u + '" aria-label="查看' + esc(f.name) + '的展示信息"><img src="' + f.img + '" alt=""><b>' + esc(f.name) + '</b><span>LV' + m.lv + '</span></button><span class="hint">经验 +' + fmt(homeExp(x)) + '</span>' :
        '<div class="home-slot-empty"><span aria-hidden="true">＋</span><b>空槽位</b></div>') +
        '<button type="button" class="btn primary" data-home-pick="' + i + '">' + (m ? '切换精灵' : '添加精灵') + '</button></article>';
    }).join('') + '</div>';
  }
  function baseMonPickerBody(close) {
    var slots = GROW.homeSlots(acc), slot = ex.homePickSlot, current = slots[slot];
    if (!(slot >= 0 && slot < slots.length)) return '<p class="hint">槽位已变化，请返回重新选择。</p><div class="soc-foot"><button type="button" class="btn" data-home-pick-back="1">返回槽位</button>' + close + '</div>';
    var displayed = new Set(home().mons.map(function (x) { return x.u; }));
    var inSpa = (acc.spa && acc.spa.u) || [];
    var choices = acc.mons.map(function (m) {
      var why = '';
      if (current && current.u === m.u) why = '当前槽位';
      else if (displayed.has(m.u)) why = '展示中';
      else if (inSpa.indexOf(m.u) >= 0) why = '温泉中';
      else if (GROW.inFarm(acc, m.u)) why = '种植园';
      else if (GROW.inNursery(acc, m.u)) why = '保育仓';
      else if (GROW.inForge(acc, m.u)) why = '冶炼房';
      return { m: m, watch: LIFE.level(m, 'watch'), why: why };
    }).sort(function (a, b) { return Number(!!a.why) - Number(!!b.why) || b.watch - a.watch || b.m.lv - a.m.lv; });
    var selected = choices.find(function (c) { return !c.why && c.m.u === ex.homePickChoice; });
    function detail(c) { return 'LV' + c.m.lv + ' · ' + (c.watch ? LIFE.name('watch', c.watch) : '监督 —') + (c.why ? ' · ' + c.why : ''); }
    return '<div class="home-picker-head"><button type="button" class="btn ghost" data-home-pick-back="1">‹ 返回槽位</button><b>槽位 ' + (slot + 1) + (current ? ' · 切换精灵' : ' · 添加精灵') + '</b></div>' +
      estateChoiceList(choices, function (m) {
        return ' data-home-choice="' + m.u + '" aria-pressed="' + (selected && selected.m === m ? 'true' : 'false') + '"';
      }, detail) +
      (current ? '<p class="hint">切换时结算 ' + esc(form(mon(current.u)).name) + ' 的展示经验。</p>' : '') +
      '<div class="home-picker-confirm"><span data-home-picked>' + (selected ? '已选：' + esc(form(selected.m).name) + ' · LV' + selected.m.lv : '请选择一只精灵') + '</span>' +
      '<div class="home-picker-actions"><button type="button" class="btn primary" data-home-confirm="1"' + (selected ? '' : ' disabled') + '>' + (current ? '确认切换' : '确认添加') + '</button>' + close + '</div></div>';
  }
  function refreshBasePanel() {
    var d = document.querySelector('#pg-explore .bp-dlg');
    if (!d) return;
    var active = document.activeElement, attr = active && active.attributes && Array.from(active.attributes).find(function (a) { return a.name.indexOf('data-') === 0; });
    var scroll = d.querySelector('.estate-choice-scroll'), scrollTop = scroll ? scroll.scrollTop : 0;
    d.outerHTML = basePanelHTML(ex.bpanel);
    var panel = document.querySelector('#pg-explore .bp-dlg');
    if (panel) {
      var list = panel.querySelector('.estate-choice-scroll');
      if (list) list.scrollTop = scrollTop;
      var target = attr && Array.from(panel.querySelectorAll('button:not(:disabled)')).find(function (b) { return b.getAttribute(attr.name) === attr.value; });
      target = target || panel.querySelector('[data-home-choice]:not(:disabled), [data-home-pick], [data-home-pick-back]');
      if (target) target.focus({ preventScroll:true });
    }
  }
  // 点基地里的精灵弹出的面板
  function baseMonBody(u) {
    var H = home(), x = H.mons.filter(function (y) { return y.u === u; })[0], m = x && mon(u); if (!m) return '';
    var f = form(m), min = homeMins(x);
    return '<div class="bpm-top"><img class="bpm-img" src="' + f.img + '" alt=""><div class="bpm-txt"><h2>' + esc(f.name) + '</h2><p class="bpm-lv">LV' + m.lv + '</p>' +
      '<ul class="bpm-st"><li>已展示 <b>' + durText(min) + '</b>' + (min >= HOME_CAP_H * 60 ? '（已满 ' + HOME_CAP_H + ' 小时）' : '') + '</li><li>现在收回可得 <b>+' + fmt(homeExp(x)) + '</b> 经验</li>' + (x.st ? '<li>这一轮被好友偷走了 <b>' + fmt(x.st) + '</b> 经验（收获后重新计算）</li>' : '') + '<li>每小时 <b>' + homeRate(m) + '</b> 经验</li>' +
      '</ul></div></div>' +
      '<div class="bpm-act">' + (homeFull(x) ? '<button type="button" class="btn primary" data-hreap="' + u + '">收获经验并重新计时</button>' : '') + '<button type="button" class="btn" data-hpoke2="' + u + '">摸摸它</button>' +
      '<button type="button" class="btn ghost" data-hm="' + u + '">收回</button></div>';
  }
  /* ---------- 基地（2026-10-31，取代原来的茶室）：2.5D 房间，可以换房型、摆放摆件 ----------
   * 房型、摆件在基地商城用能量买（js/engine/tx.js 的 baseBuy，记在 acc.baseInv）；摆放记在 acc.home.layout = { room, deco: [{ k, x, y, f }] }
   * x、y 是摆件脚底在房间里的位置（百分比）；f = 1 左右翻转。地板摆件只能放在地板区域，墙壁摆件只能挂在墙壁区域（见下面的 BASE_UI） */
  /* 2026-10-31：地板、墙壁按每个房型的画面描出来（多边形，百分比坐标）：floor 能走、能放地板摆件的地面；wall 能挂墙壁摆件的墙面；block 地面上不能放东西的地方（地洞、控制台；海底穹顶的水池和右边白色平台都能走）；mons 精灵展示的站位 */
  var BASE_UI = {
    r1: { img: 'images/base/room1.jpg', floor: [[[0,50],[4,40],[8,33],[14,30],[22,36],[27,31],[40,27],[58,27],[70,30],[76,32],[86,32],[90,44],[95,58],[97,70],[93,80],[84,88],[82,93],[80,100],[0,100]]], wall: [], block: [], mons: [[22,88],[46,82],[70,72],[34,66],[58,60],[84,66],[8,76]] },
    r2: { img: 'images/base/room2.jpg', floor: [[[0,63],[9,55],[14,51],[24,44],[33,41],[42,41],[54,43],[66,43],[72,47],[75,54],[82,60],[92,63],[100,61],[100,100],[0,100]],[[54,30],[55,25],[58,21],[62,19],[72,18.5],[80,19],[88,21],[93,25],[96,30],[98,38],[98,50],[96,57],[92,60],[88,61],[80,58],[75,53],[73,46],[71,41],[64,38],[57,36]]], wall: [[[0,16],[8,8],[30,2],[32,22],[30,32],[18,37],[9,50],[6,56],[0,59]],[[35,4],[54,4],[56,22],[35,22]],[[58,0],[100,0],[100,32],[94,24],[84,19],[62,18],[57,10]]], block: [], mons: [[14,82],[80,82],[48,72],[84,42],[18,66],[76,96],[6,94]] },
    r3: { img: 'images/base/room3.jpg', floor: [[[33,47],[67,47],[85,61],[88,70],[90,82],[91,100],[9,100],[10,82],[12,70],[15,61]]], wall: [[[17,8],[29,2],[25,20],[23,43],[17,43]],[[71,2],[83,8],[83,43],[77,43],[75,20]],[[4,36],[15,30],[15,58],[11,74],[5,70]],[[85,30],[96,36],[95,70],[89,74],[85,58]]], block: [[[45,47],[55,47],[55,56],[45,56]]], mons: [[22,88],[47,82],[74,72],[32,68],[62,64],[80,92],[18,74]] },
    r4: { img: 'images/base/room4.jpg', floor: [[[24,42],[31,34],[45,30],[58,29],[70,32],[80,39],[86,46],[90,56],[92,70],[90,82],[84,90],[72,94],[66,100],[22,100],[20,92],[13,76],[10,66],[16,60],[22,58],[26,52]]], wall: [[[22,8],[40,4],[60,0],[82,0],[86,12],[88,30],[85,40],[80,37],[70,30],[58,27],[45,28],[30,32],[24,37],[22,26]]], block: [], mons: [[26,90],[74,88],[80,66],[26,68],[62,40],[44,42],[20,78]] },
    r5: { img: 'images/base/room5.jpg', floor: [[[17,48],[28,43],[55,43],[65,48],[83,50],[90,63],[90,83],[83,98],[22,98],[14,84],[9,60]],[[26,25],[44,22],[47,35],[58,35],[58,23],[64,24],[63,47],[58,47],[57,39],[43,40],[25,34]]], wall: [[[3,6],[9,4],[13,22],[8,33]],[[91,4],[97,0],[98,42],[94,45],[91,25]]], block: [], mons: [[24,86],[46,80],[70,74],[32,62],[57,57],[82,87],[18,70]] },
    r6: { img: 'images/base/room6.jpg', floor: [[[24,43],[37,40],[66,40],[77,44],[87,58],[91,72],[85,91],[78,99],[19,99],[8,86],[9,69],[17,53]]], wall: [[[24,10],[35,3],[67,3],[75,13],[77,31],[66,30],[35,30],[23,33]],[[13,8],[21,4],[19,35],[14,48],[8,62],[5,61]],[[80,5],[87,12],[95,52],[91,63],[85,49],[79,33]]], block: [], mons: [[24,87],[46,81],[70,73],[32,62],[57,55],[79,90],[19,71]] },
    r7: { img: 'images/base/room7.jpg', floor: [[[20,54],[80,54],[94,85],[97,95],[3,95],[7,85]]], wall: [], block: [[[14,79],[20,77],[25,81],[25,87],[20,90],[14,87]]], mons: [[31,89],[49,82],[71,76],[34,68],[61,61],[84,91],[12,92]] },
    r8: { img: 'images/base/room8.jpg', floor: [[[45,44],[61,41],[80,52],[88,67],[91,81],[84,96],[78,99],[24,99],[22,91],[12,85],[8,75],[23,66],[39,58]],[[10,19],[19,16],[31,19],[36,26],[24,34],[13,30],[7,24]]], wall: [[[54,3],[60,4],[63,31],[57,34],[53,30]],[[67,1],[76,3],[84,18],[88,43],[82,49],[72,39],[68,20]]], block: [], mons: [[28,87],[49,82],[73,74],[37,69],[61,56],[78,92],[18,77]] },
    r9: { img: 'images/base/room9.jpg', floor: [[[3,57],[12,58],[25,64],[32,57],[47,51],[59,51],[68,63],[66,85],[61,94],[44,98],[27,96],[14,99],[3,97]],[[7,30],[14,25],[25,24],[31,32],[32,45],[25,56],[14,59],[6,49]],[[60,35],[68,29],[71,23],[87,20],[93,32],[96,51],[96,69],[90,88],[78,94],[69,91],[69,71],[61,53]]], wall: [[[35,28],[47,28],[58,32],[56,42],[38,43]]], block: [[[84,39],[91,39],[94,43],[92,50],[86,51],[82,47]]], mons: [[17,87],[45,84],[77,76],[39,66],[74,57],[18,48],[87,62]] }
  };
  var DECO_IMG = { d13: 'images/base/deco13.svg', d14: 'images/base/deco14.svg', d15: 'images/base/deco15.svg', d16: 'images/base/deco16.svg', d12: 'images/base/christmas_tree.png', d1: 'images/base/deco1.webp', d2: 'images/base/deco2.webp', d3: 'images/base/deco3.webp', d4: 'images/base/deco4.webp', d5: 'images/base/deco5.webp', d6: 'images/base/deco6.webp', d7: 'images/base/deco7.webp', d9: 'images/base/deco9.webp', d10: 'images/base/deco10.webp', d11: 'images/base/deco11.webp' };
  // 可以点的摆件：发现纪念弹出说明，留言板打开留言
  var DECO_ACT = { d1: 'char', d2: 'char', d3: 'char', d4: 'char', d5: '叶粒种子', d6: '水臂乌贼', d7: '方头蘑菇', d9: 'mm', d10: 'msg', d11: 'cup', d12: 'christmas', d13: 'memorial', d14: 'memorial', d15: 'memorial', d16: 'memorial' };
  var DECO_SIZE = { d12: 2.25, d20: 2.4 };
  Object.keys(HOTPOT.SHOP).forEach(function (k) {
    DECO_IMG[k] = 'images/base/hotpot-' + k + '.webp';
    DECO_ACT[k] = 'memorial';
  });
  // 明明画像的面板：大图 + 荣誉（2026-11-01）
  var MM_HONORS = ['军衔：少校', '湖北理科高考优胜者', '华中科技大学光学与电子信息学院优秀毕业生', '荆楚号古城防卫部总教官'];
  function mmPortraitBody() {
    return '<div class="mm-por"><div class="mm-frame"><img src="' + CHARS.mm + '" alt="明明教官"></div><div class="mm-txt"><h2>明明教官</h2><p class="hint">古城防卫部</p><h4>荣誉</h4><ul>' + MM_HONORS.map(function (t) { return '<li>🏅 ' + esc(t) + '</li>'; }).join('') + '</ul></div></div>';
  }
  // 黑洞家摆件的角色介绍（2026-11-03）：点摆件弹出，样式和明明画像一样
  var DECO_CHAR = {
    d1: { sub: '黑洞独角兽', t: ['世界上最后一只黑洞独角兽，耳朵里的黑洞直接连着多维宇宙；为了躲避宇宙猎人的追杀，被逃出孤儿院的山楂和 OCT 捡回了家。', '性格友好又容易害羞，平时忌讳使用魔法，却是个痴迷魔术的狂热爱好者，只是出人意料地没什么天赋。'] },
    d2: { sub: '飞狼族', t: ['沿用了孤儿院里的名字 October，种族是飞狼族，但在孤儿院没机会练习，其实不太会飞，可能还有点恐高。', '家里最靠谱的那一个，总穿着家居服，把家务打理得井井有条，还喜欢偷偷买可爱的东西（但不承认）。'] },
    d3: { sub: '牌牌', t: ['戴着高礼帽、眼睛上贴着扑克牌纹样眼罩的神秘人物，大家都叫他「牌牌」。', '关于他的事情知道得还不多，真实身份仍然是个谜。'] },
    d4: { sub: '山楂', t: ['在孤儿院被赐名 May，更喜欢被叫作「山楂」；是只兔子，因为当年用女孩子的身份更容易混进孤儿院内部，习惯了穿女装。', '三无，身手很好，曾经是家务全能的女仆长；逃出孤儿院后放松下来变得懒散，最爱发呆睡觉，偶尔做点保安工作打打杂。'] }
  };
  function decoCharBody(k) {
    var C = DECO_CHAR[k], X = TX.D.BASE_DECO[k] || {}; if (!C) return '';
    return '<div class="mm-por ch-por"><div class="mm-frame ch-frame"><img src="' + DECO_IMG[k] + '" alt="' + esc(X.n || '') + '"></div><div class="mm-txt"><h2>' + esc(X.n || '') + '</h2><p class="hint">黑洞家 · ' + esc(C.sub) + '</p>' +
      C.t.map(function (x) { return '<p class="ch-line">' + esc(x) + '</p>'; }).join('') + '</div></div>';
  }
  function baseInv() { var B = (acc && acc.baseInv) || {}; return { rooms: B.rooms || {}, deco: B.deco || {} }; }
  function roomOwned(k) { return k === 'r1' || !!baseInv().rooms[k]; }
  function baseRoomSource(k) { var R = TX.D.BASE_ROOMS[k]; return !R ? '未知房型' : k === 'r1' ? '默认房型' : R.source || (R.price && !R.noShop ? '基地商城 · ' + fmt(R.price) + ' 能量' : '暂不可获得'); }
  function decoOwn(k) { return baseInv().deco[k] | 0; }
  function baseDecoActive(d) { var D = d && TX.D.BASE_DECO[d.k]; return !!D && !D.retired; }
  function baseLayout() {
    var H = home();
    if (!H.layout || typeof H.layout !== 'object') H.layout = { room:'r1', deco:[] };
    if (!roomOwned(H.layout.room) || !BASE_UI[H.layout.room]) H.layout.room = 'r1';
    H.layout.deco = Array.isArray(H.layout.deco) ? H.layout.deco.filter(baseDecoActive) : [];
    return H.layout;
  }
  function decoLayer(k) { var X = TX.D.BASE_DECO[k]; return X ? X.layer : 'floor'; }
  function inPoly(x, y, P) { var c = false; for (var i = 0, j = P.length - 1; i < P.length; j = i++) { var a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  function baseOk(R, layer, x, y) { return R[layer].some(function (P) { return inPoly(x, y, P); }) && !(layer === 'floor' && R.block.some(function (P) { return inPoly(x, y, P); })); }
  var baseGrid = {};
  // 可以放的点（每 1% 一个），拖出范围时吸到最近的一个；房间图是 1400×817，纵向 1% 只有横向的 0.58 那么长
  function baseSnap(room, layer, x, y) {
    var R = BASE_UI[room] || BASE_UI.r1; if (baseOk(R, layer, x, y)) return [x, y];
    var key = room + layer, G = baseGrid[key];
    if (!G) { G = baseGrid[key] = []; for (var gx = 2; gx <= 98; gx++) for (var gy = 3; gy <= 99; gy++) if (baseOk(R, layer, gx, gy)) G.push([gx, gy]); }
    var best = null, bd = 1e9; G.forEach(function (q) { var dx = q[0] - x, dy = (q[1] - y) * 0.58, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = q; } });
    return best ? [best[0], best[1]] : [x, y];
  }
  function floorTop(room) { var R = BASE_UI[room] || BASE_UI.r1, t = 100; (R.floor[0] || []).forEach(function (q) { t = Math.min(t, q[1]); }); return t; }   // 只看主地板（海底穹顶右边的白色平台单独一块，比主地板高，不参与纵深计算）
  // 基地里精灵的大小（2026-10-31）：按进化阶段来，一阶最小、最终形态最大（单形态的算最终形态）；越靠里（越往上）画得越小
  function baseFigW(sid, stage, room, y) {
    var S0 = SPMAP[sid], n = S0 && S0.evo ? S0.evo.length : 1, fr = n > 1 ? Math.min(1, (stage || 0) / (n - 1)) : 1;
    var ft = floorTop(room), dep = 0.82 + 0.3 * Math.max(0, Math.min(1, (y - ft) / (100 - ft)));
    return Math.round((5 + 6 * fr) * dep * 100) / 100;
  }
  function baseMonPos(room, i) { var R = BASE_UI[room] || BASE_UI.r1; return R.mons[i] || R.mons[0]; }
  function baseZonesSVG(room) {
    var R = BASE_UI[room] || BASE_UI.r1, pg = function (P, c) { return '<polygon class="' + c + '" points="' + P.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') + '"/>'; };
    return '<svg class="base-zones" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' + R.wall.map(function (P) { return pg(P, 'zw'); }).join('') + R.floor.map(function (P) { return pg(P, 'zf'); }).join('') + R.block.map(function (P) { return pg(P, 'zb'); }).join('') + '</svg>';
  }
  // 越靠里（越往上）的地板摆件画得越小，看起来有纵深
  function decoHTML(d, i, room, edit, sel) {
    var fl = floorTop(room), wall = decoLayer(d.k) === 'wall', q = baseSnap(room, wall ? 'wall' : 'floor', +d.x || 50, +d.y || 80);
    d = { k: d.k, x: q[0], y: q[1], f: d.f };
    var sc = wall ? 0.9 : 0.72 + 0.42 * Math.max(0, Math.min(1, (d.y - fl) / (100 - fl)));
    return '<div class="bdeco' + (wall ? ' wall' : '') + (d.f ? ' flip' : '') + (edit && sel === i ? ' sel' : '') + (!edit && DECO_ACT[d.k] ? ' act' : '') + '" data-dk="' + d.k + '" data-bi="' + i + '" style="left:' + d.x + '%;top:' + d.y + '%;width:' + (7.2 * sc * (DECO_SIZE[d.k] || 1)).toFixed(2) + '%;z-index:' + (edit && sel === i ? 150 : wall ? 2 : Math.round(d.y)) + '"><img src="' + (DECO_IMG[d.k] || '') + '" alt="' + esc((TX.D.BASE_DECO[d.k] || {}).n || '') + '" draggable="false"></div>';
  }
  function baseRoomHTML(L, inner, edit) {
    L = L || { room: 'r1', deco: [] }; var R = BASE_UI[L.room] || BASE_UI.r1;
    return '<div class="home-room base-room' + (edit ? ' editing' : '') + '" id="base-room" data-terrain-room="' + esc(L.room || 'r1') + '"><img class="home-bg" src="' + R.img + '" alt="">' +
      (L.deco || []).filter(baseDecoActive).map(function (d, i) { return decoHTML(d, i, L.room, !!edit, edit ? edit.sel : -1); }).join('') + (edit ? baseZonesSVG(L.room) : '') + (inner || '') + '</div>';
  }
  function baseEditBar() {
    var E0 = ex.baseEdit, used = {}; E0.deco.forEach(function (d) { used[d.k] = (used[d.k] | 0) + 1; });
    var sel = E0.deco[E0.sel];
    var myRooms = Object.keys(TX.D.BASE_ROOMS).filter(roomOwned), myDeco = Object.keys(TX.D.BASE_DECO).filter(function (k) { return !TX.D.BASE_DECO[k].retired && decoOwn(k) > 0; });
    return '<div class="base-edit be-sheet' + (ex.beMin ? ' min' : '') + '"><div class="be-head"><button type="button" class="btn ghost be-min" data-bemin="1" aria-label="' + (ex.beMin ? '展开' : '收起') + '">' + (ex.beMin ? '▲' : '▼') + '</button><b>编辑基地</b><span class="hint">拖动摆件调整位置，最多摆 ' + TX.D.BASE_DECO_MAX + ' 个。<span class="be-lg"><i class="zf"></i>地板（放地板摆件）<i class="zw"></i>墙壁（挂墙壁摆件）<i class="zb"></i>不能放</span></span>' +
      '<span class="be-save"><button type="button" class="btn ghost" data-becancel="1">取消</button><button type="button" class="btn primary" data-besave="1">保存</button></span></div>' +
      (sel ? '<div class="be-sel"><b>已选中：' + esc(TX.D.BASE_DECO[sel.k].n) + '</b><button type="button" class="btn" data-beflip="1">↔ 左右转向</button><button type="button" class="btn ghost" data-bedel="1">收进摆件库</button></div>' : '') +
      '<div class="be-body"><h4>房型</h4><div class="be-rooms">' + myRooms.map(function (k) {
        var on = E0.room === k;
        return '<button type="button" class="be-room' + (on ? ' on' : '') + '" data-beroom="' + k + '"><img src="' + BASE_UI[k].img + '" alt=""><b>' + esc(TX.D.BASE_ROOMS[k].n) + '</b><small>' + (on ? '使用中' : '点击换上') + '</small></button>';
      }).join('') + '</div>' +
      '<h4>摆件库 <span class="hint">点一下放进基地</span></h4>' + (myDeco.length ? '<div class="be-decos">' + myDeco.map(function (k) {
        var left = decoOwn(k) - (used[k] | 0), X = TX.D.BASE_DECO[k];
        return '<button type="button" class="be-deco" data-beadd="' + k + '"' + (left > 0 && E0.deco.length < TX.D.BASE_DECO_MAX ? '' : ' disabled') + '><img src="' + DECO_IMG[k] + '" alt=""><b>' + esc(X.n) + '</b><small>' + (X.layer === 'wall' ? '墙壁' : '地板') + ' · ' + (left > 0 ? '还能放 ' + left + ' 个' : '已全部摆出') + '</small></button>';
      }).join('') + '</div>' : '<p class="hint">还没有摆件，去<button type="button" class="linkbtn" data-bshop="1">基地商城</button>买几个吧。</p>') + '</div></div>';
  }
  function baseClamp(d, room) {
    var q = baseSnap(room, decoLayer(d.k) === 'wall' ? 'wall' : 'floor', Math.max(1, Math.min(99, +d.x || 50)), Math.max(1, Math.min(100, +d.y || 80)));
    d.x = Math.round(q[0] * 10) / 10; d.y = Math.round(q[1] * 10) / 10;
    return d;
  }
  $('pg-explore').addEventListener('click', function (e) {
    if (e.target.classList && e.target.classList.contains('bp-dlg')) { ex.bpanel = null; ex.fpanel = null; e.target.remove(); return; }
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.homePick != null) { ex.homePickSlot = +b.dataset.homePick; ex.homePickChoice = null; var x = GROW.homeSlots(acc)[ex.homePickSlot]; ex.homePickFrom = x ? x.u : null; ex.bpanel = 'homePick'; refreshBasePanel(); return; }
    if (b.dataset.homePickBack) { ex.bpanel = 'mons'; refreshBasePanel(); return; }
    if (b.dataset.homeChoice && !b.disabled) {
      var picker = b.closest('.estate-picker-box'), selected = picker.querySelector('[data-home-choice][aria-pressed="true"]');
      if (selected) selected.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', 'true');
      ex.homePickChoice = +b.dataset.homeChoice;
      picker.querySelector('[data-home-picked]').textContent = '已选：' + b.querySelector('b').textContent + ' · LV' + mon(ex.homePickChoice).lv;
      picker.querySelector('[data-home-confirm]').disabled = false;
      return;
    }
    if (b.dataset.homeConfirm) {
      if (b.disabled || !ex.homePickChoice) return;
      b.disabled = true;
      txRun('home', { a: 'put', slot: ex.homePickSlot, u: ex.homePickChoice, from: ex.homePickFrom }, function (r) {
        ex.bpanel = 'mons'; ex.homePickChoice = null; renderHome(); renderRes();
        toast('已更新槽位 ' + (r.slot + 1) + '。' + (r.g ? gainMsg(r.g) : ''));
      }, function (err) { refreshBasePanel(); if (err) toast(err); });
      return;
    }
    if (b.dataset.bshop && ex.view === 'home') { ex.bpanel = 'shop'; renderHome(); return; }
    if (b.dataset.bstog) { var sd = b.closest('.base-side'), h2 = sd.classList.toggle('hid'), skey = b.dataset.bstog === '1' ? 'hs-bside-hide' : b.dataset.bstog; try { localStorage.setItem(skey, h2 ? '1' : '0'); } catch (er) {} b.setAttribute('aria-label', (h2 ? '展开' : '收起') + (b.dataset.bstogName || (skey === 'hs-bside-hide' ? '基地菜单' : '种植园菜单'))); b.title = h2 ? '展开' : '收起'; return; }
    if (b.dataset.bpanel) { ex.bpanel = b.dataset.bpanel; renderHome(); return; }
    if (b.dataset.bpx) { ex.bpanel = null; ex.fpanel = null; var dlx = document.querySelector('.bp-dlg'); if (dlx) dlx.remove(); return; }
    if (b.dataset.hmon) { ex.bpanel = 'mon:' + b.dataset.hmon; renderHome(); return; }
    if (b.dataset.hpoke2) {
      var fg = document.querySelector('#base-room .hm-fig[data-hu="' + b.dataset.hpoke2 + '"]'), im = document.querySelector('.bp-dlg .bpm-img');
      [fg, im].forEach(function (z) { if (z) estateHop(z); }); return;
    }
    if (b.dataset.bemin) { ex.beMin = !ex.beMin; var bar0 = document.querySelector('.base-edit'); if (bar0) bar0.outerHTML = baseEditBar(); return; }
    if (b.dataset.bshop) { if (ex.baseEdit && !confirmLeaveEdit()) return; ex.baseEdit = null; ex.view = 'baseshop'; ex.area = '天门'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.bedit) { ex.bpanel = null; var L0 = baseLayout(); ex.baseEdit = { room: L0.room, deco: L0.deco.map(function (d) { return { k: d.k, x: d.x, y: d.y, f: d.f ? 1 : 0 }; }), sel: -1 }; renderHome(); var rm = $('base-room'); if (rm) HSVIEW.to(0, HSVIEW.top(rm) - 10); return; }
    var E0 = ex.baseEdit; if (!E0) return;
    if (b.dataset.becancel) { ex.baseEdit = null; renderHome(); return; }
    if (b.dataset.besave) { var H = home(); H.layout = { room: E0.room, deco: E0.deco.map(function (d) { return baseClamp({ k: d.k, x: d.x, y: d.y, f: d.f ? 1 : 0 }, E0.room); }) }; ex.baseEdit = null; save(); renderHome(); toast('基地布置已保存。'); return; }
    if (b.dataset.beroom) { var k = b.dataset.beroom; if (!roomOwned(k)) { toast(baseRoomSource(k)); return; } E0.room = k; E0.deco.forEach(function (d) { baseClamp(d, k); }); renderHome(); return; }
    if (b.dataset.beadd) { var dk = b.dataset.beadd, fl = floorTop(E0.room); E0.deco.push(baseClamp({ k: dk, x: 40 + Math.random() * 20, y: decoLayer(dk) === 'wall' ? fl * 0.5 : fl + (100 - fl) * 0.55, f: 0 }, E0.room)); E0.sel = E0.deco.length - 1; renderHome(); return; }
    if (b.dataset.beflip && E0.deco[E0.sel]) { E0.deco[E0.sel].f = E0.deco[E0.sel].f ? 0 : 1; renderHome(); return; }
    if (b.dataset.bedel && E0.deco[E0.sel]) { E0.deco.splice(E0.sel, 1); E0.sel = -1; renderHome(); return; }
  });
  function confirmLeaveEdit() { return true; }   // 编辑中离开：直接放弃没保存的改动
  // 点摆件（不在编辑模式时）打开对应的说明或面板
  document.addEventListener('click', function (e) {
    var el = e.target.closest('.bdeco.act'); if (!el || ex.baseEdit) return;
    var k = el.dataset.dk, A = DECO_ACT[k], mine = !!el.closest('#pg-explore'); if (!A) return;
    if (A === 'mm') {
      if (mine) { ex.bpanel = 'mm'; renderHome(); return; }
      var dm = document.createElement('div'); dm.className = 'soc-dlg'; dm.innerHTML = '<div class="soc-box bp-box mm-box" role="dialog" aria-modal="true">' + mmPortraitBody() + '<div class="soc-foot"><button type="button" class="btn primary" data-decox="1">关闭</button></div></div>';
      document.body.appendChild(dm); dm.addEventListener('click', function (ev) { if (ev.target === dm || ev.target.closest('[data-decox]')) dm.remove(); }); return;
    }
    if (A === 'char') {
      var dch = document.createElement('div'); dch.className = 'soc-dlg'; dch.innerHTML = '<div class="soc-box bp-box mm-box" role="dialog" aria-modal="true">' + decoCharBody(k) + '<div class="soc-foot"><button type="button" class="btn primary" data-decox="1">关闭</button></div></div>';
      document.body.appendChild(dch); dch.addEventListener('click', function (ev) { if (ev.target === dch || ev.target.closest('[data-decox]')) dch.remove(); }); return;
    }
    if (A === 'cup') {   // 冠军奖杯（2026-11-02）：冠军和夺冠主力精灵由服务器按决赛的回放算（server/contest.js）
      var dc = document.createElement('div'); dc.className = 'soc-dlg'; dc.id = 'cup-dlg';
      var cupDraw = function (txt) { dc.innerHTML = '<div class="soc-box deco-box cup-box" role="dialog" aria-modal="true"><img src="' + DECO_IMG.d11 + '" alt=""><h3>' + esc(TX.D.BASE_DECO.d11.n) + '</h3><p>' + txt + '</p><div class="soc-foot"><button type="button" class="btn primary" data-decox="1">关闭</button></div></div>'; };
      cupDraw('正在读取冠军资料……'); document.body.appendChild(dc);
      dc.addEventListener('click', function (ev) { if (ev.target === dc || ev.target.closest('[data-decox]')) dc.remove(); });
      var C0 = window.CLOUD; if (!C0 || !C0.api) { cupDraw('要联网后才能查看冠军资料。'); return; }
      C0.api('GET', '/api/contest/champ').then(function (r) {
        if (!r || !r.name) { cupDraw('冠军资料暂时读不到。'); return; }
        var ms = (r.mons || []).map(function (x) { return x.nick || (SPMAP[x.id] && SPMAP[x.id].name) || x.id; });
        cupDraw('<b>' + esc(r.name) + '</b> 获得了第一届做题大王争霸赛的冠军' + (ms.length ? '，' + (r.gender === 'f' ? '她' : '他') + '的夺冠主力精灵是 <b>' + ms.map(esc).join('</b>、<b>') + '</b>' : '') + '。');
      }, function () { cupDraw('冠军资料暂时读不到。'); });
      return;
    }
    if (A === 'msg') { if (!mine) { toast('留言板在下面，给主人留句话吧。'); return; } if (!baseOnline()) { toast('留言板需要联网：用服务器网址打开游戏并登录后才能用。'); return; } ex.bpanel = 'msg'; renderHome(); return; }
    var old = $('deco-dlg'); if (old) old.remove();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'deco-dlg';
    d.innerHTML = '<div class="soc-box deco-box" role="dialog" aria-modal="true"><img src="' + DECO_IMG[k] + '" alt=""><h3>' + esc(TX.D.BASE_DECO[k].n) + '</h3><p>' + (TX.D.BASE_DECO[k].desc ? esc(TX.D.BASE_DECO[k].desc) : A === 'christmas' ? '以此纪念2026年底在海伦娜星，与朋友们的圣诞奇遇。' : '2019 年，在省实验中学 4 班发现了' + esc(A) + '。') + '</p><div class="soc-foot"><button type="button" class="btn primary" data-decox="1">知道了</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (ev) { if (ev.target === d || ev.target.closest('[data-decox]')) d.remove(); });
  });
  // 编辑模式下拖动摆件（鼠标、触屏都可以）
  (function () {
    var drag = null;
    $('pg-explore').addEventListener('pointerdown', function (e) {
      var E0 = ex.baseEdit; if (!E0) return;
      var el = e.target.closest('#base-room .bdeco'); if (!el) { if (e.target.closest('#base-room') && E0.sel >= 0) { E0.sel = -1; renderHome(); } return; }
      e.preventDefault();
      var i = +el.dataset.bi, room = $('base-room').getBoundingClientRect();
      if (E0.sel !== i) { E0.sel = i; Array.prototype.forEach.call(document.querySelectorAll('#base-room .bdeco'), function (x) { var j = +x.dataset.bi, on = j === i; x.classList.toggle('sel', on); if (E0.deco[j]) x.style.zIndex = on ? 150 : decoLayer(E0.deco[j].k) === 'wall' ? 2 : Math.round(E0.deco[j].y); }); var bar = document.querySelector('.base-edit'); if (bar) bar.outerHTML = baseEditBar(); }
      drag = { i: i, el: $('base-room').querySelector('.bdeco[data-bi="' + i + '"]'), rect: room, x0: e.clientX, y0: e.clientY, dx: E0.deco[i].x, dy: E0.deco[i].y, rotated: document.body.classList.contains('estate-rotated') };
      try { $('base-room').setPointerCapture(e.pointerId); } catch (er) {}
    });
    $('pg-explore').addEventListener('pointermove', function (e) {
      if (!drag || !ex.baseEdit) return;
      var E0 = ex.baseEdit, d = E0.deco[drag.i]; if (!d) return;
      if (!drag.el || !drag.el.isConnected) { drag.el = document.querySelector('#base-room .bdeco[data-bi="' + drag.i + '"]'); if (!drag.el) return; }   // 拖动途中基地被重画过：重新找一下这个摆件
      d.x = drag.dx + (drag.rotated ? (e.clientY - drag.y0) / drag.rect.height : (e.clientX - drag.x0) / drag.rect.width) * 100;
      d.y = drag.dy + (drag.rotated ? (drag.x0 - e.clientX) / drag.rect.width : (e.clientY - drag.y0) / drag.rect.height) * 100;
      baseClamp(d, E0.room);
      var tmp = document.createElement('div'); tmp.innerHTML = decoHTML(d, drag.i, E0.room, true, drag.i); var nw = tmp.firstChild;
      drag.el.style.left = nw.style.left; drag.el.style.top = nw.style.top; drag.el.style.width = nw.style.width; drag.el.style.zIndex = nw.style.zIndex;
    });
    var end = function () { drag = null; };
    $('pg-explore').addEventListener('pointerup', end); $('pg-explore').addEventListener('pointercancel', end);
  })();
  /* 基地商城：房型（买一次）、摆件（可以买很多个） */
  function renderBaseShop() {
    $('pg-explore').innerHTML = '<div class="crumb"><button type="button" class="btn ghost" data-bhome="1">‹ 返回基地</button><b>基地商城</b></div>' + baseShopBody();
  }
  function baseShopRefresh() { if (ex.view === 'home') renderHome(); else renderBaseShop(); }
  function baseShopBody() {
    var q = function (k) { return Math.max(1, Math.min(20, shopQty['bd-' + k] || 1)); };
    return '<div class="shop-bal"><span class="tape l"></span>当前能量 <b>' + fmt(acc.energy) + '</b></div>' +
      '<h3 class="sec bs-h">房型</h3><div class="bs-rooms">' + Object.keys(TX.D.BASE_ROOMS).map(function (k) {
        var R = TX.D.BASE_ROOMS[k], own = roomOwned(k);
        return '<article class="bs-room"><span class="tape r"></span><img src="' + BASE_UI[k].img + '" alt=""><div class="bs-txt"><b>' + esc(R.n) + '</b>' +
          (own ? '<button type="button" class="btn" data-bbuy="room|' + k + '" disabled>' + (k === 'r1' ? '默认房型' : '已拥有') + '</button>' : R.noShop || !R.price ? '<button type="button" class="btn" data-bbuy="room|' + k + '" disabled>' + esc(baseRoomSource(k)) + '</button>' : '<button type="button" class="btn primary" data-bbuy="room|' + k + '"' + (acc.energy >= R.price ? '' : ' disabled') + '>' + (acc.energy >= R.price ? '购买 · ' + fmt(R.price) + ' 能量' : '能量不足（' + fmt(R.price) + '）') + '</button>') + '</div></article>';
      }).join('') + '</div>' +
      '<h3 class="sec bs-h">摆件</h3><div class="shop-grid">' + Object.keys(TX.D.BASE_DECO).filter(function (k) { return !TX.D.BASE_DECO[k].noShop; }).map(function (k) {
        var X = TX.D.BASE_DECO[k], n = q(k), cost = X.price * n, ok = acc.energy >= cost;
        return '<article class="shop-it"><span class="tape r"></span><img class="bs-deco" src="' + DECO_IMG[k] + '" alt=""><div class="si-txt"><b>' + esc(X.n) + '</b><p class="hint">' + (X.layer === 'wall' ? '墙壁摆件' : '地板摆件') + '，可以买很多个。</p><p class="si-own">持有 <b>' + decoOwn(k) + '</b></p></div>' +
          '<div class="si-buy"><span class="si-price">' + fmt(X.price) + ' <small>能量</small></span>' +
          '<div class="qty"><button type="button" class="btn ghost" data-bq="' + k + '|-1"' + (n <= 1 ? ' disabled' : '') + '>−</button><span aria-live="polite">' + n + '</span><button type="button" class="btn ghost" data-bq="' + k + '|1"' + (n >= 20 ? ' disabled' : '') + '>+</button></div>' +
          '<button type="button" class="btn primary" data-bbuy="deco|' + k + '"' + (ok ? '' : ' disabled') + '>' + (ok ? '购买 · ' + fmt(cost) : '能量不足') + '</button></div></article>';
      }).join('') + '</div>';
  }
  $('pg-explore').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.bhome) { ex.view = 'home'; ex.area = '天门'; renderExplore(); return; }
    if (b.dataset.bq) { var p = b.dataset.bq.split('|'); shopQty['bd-' + p[0]] = Math.max(1, Math.min(20, (shopQty['bd-' + p[0]] || 1) + (+p[1]))); baseShopRefresh(); return; }
    if (b.dataset.bbuy) {
      var q2 = b.dataset.bbuy.split('|'), t = q2[0], k = q2[1], n = t === 'deco' ? Math.max(1, Math.min(20, shopQty['bd-' + k] || 1)) : 1;
      b.disabled = true;
      txRun('baseBuy', { t: t, k: k, n: n }, function (r) {
        shopQty['bd-' + k] = 1; renderRes(); baseShopRefresh();
        toast(t === 'room' ? '买到了房型「' + TX.D.BASE_ROOMS[k].n + '」！在基地点「编辑基地」就能换上。' : '买到了「' + TX.D.BASE_DECO[k].n + '」×' + r.n + '，消耗 ' + fmt(r.cost) + ' 能量。在基地点「编辑基地」摆出来吧。');
      }, function () { b.disabled = false; });
    }
  });
  function renderTeaShop() {
    var nCap = Math.min(4, (acc.home && acc.home.cap) || 0), capPrice = CAP_PRICE[nCap];
    $('pg-explore').innerHTML = '<div class="crumb"><button type="button" class="btn ghost" id="ts-back">‹ 返回茶室大厅</button><b>陆羽茶室 · 茶室商店</b></div>' +
      '<div class="shop-bal"><span class="tape l"></span>当前能量 <b>' + fmt(acc.energy) + '</b></div>' +
      '<div class="shop-grid">' +
      '<article class="shop-it"><span class="tape r"></span><span class="it-ic ts-ic" aria-hidden="true">＋</span><div class="si-txt"><b>基地精灵容量 +1</b><p class="hint">基地里能同时展示的精灵多 1 只。基础 ' + HOME_BASE + ' 只，最多买 4 次，价格依次 ' + CAP_PRICE.map(fmt).join(' / ') + ' 能量。</p>' +
        '<p class="si-own">现在能展示 <b>' + homeMax() + '</b> 只 · 已购买 <b>' + nCap + '</b> / 4</p></div>' +
        '<div class="si-buy">' + (capPrice ? '<span class="si-price">' + fmt(capPrice) + ' <small>能量</small></span><button type="button" class="btn primary" data-tsbuy="cap"' + (acc.energy >= capPrice ? '' : ' disabled') + '>' + (acc.energy >= capPrice ? '扩容' : '能量不足') + '</button>' : '<button type="button" class="btn" data-tsbuy="cap" disabled>已经扩到最大（' + homeMax() + ' 只）了</button>') + '</div></article>' +
      '</div>';
  }
  function teaShopBuy() {
    var H = home(), n = Math.min(4, H.cap || 0), price = CAP_PRICE[n];
    if (!price || acc.energy < price) return;
    txRun('tea', { k: 'cap' }, function () {
      renderRes(); if (ex.view === 'teashop') renderTeaShop();
      toast('茶室扩容成功！现在可以同时展示 ' + homeMax() + ' 只精灵。');
    });
  }
  // 大厅：从这里进入自己和朋友们的房间
  var ROOMS = [
    { k: 'me', pos: [16, 60] },
    { k: 't', n: 'Threego 的房间', pos: [33, 34] },
    { k: 'h', n: 'Dr.黄 的房间', pos: [67, 34] },
    { k: 'b', n: 'Bttp 的房间', pos: [84, 60] }
  ];
  function hallSpots() {
    var open = homeOpen();
    return '<button type="button" class="mk shop' + (open ? '' : ' locked') + '"' + (open ? ' data-teashop="1"' : ' disabled') + ' style="left:50%;top:72%"><span class="mk-dot">' + (open ? '商' : '锁') + '</span><span class="mk-lab"><b>茶室商店</b><small>' + (open ? '基地扩容' : '读完「陆羽茶室」支线后开放') + '</small></span></button>' + ROOMS.map(function (R) {
      var me = R.k === 'me', label = me ? (open ? '我的基地 · ' + esc(home().name) : '我的基地') : R.n, inside = !me && open && npcHome(R.k);
      return '<button type="button" class="mk shop home' + (me ? '' : ' fr') + (inside ? ' npc-in' : '') + (open ? '' : ' locked') + '"' + (open ? (me ? ' data-home="1"' : ' data-room="' + R.k + '"') : ' disabled') + ' style="left:' + R.pos[0] + '%;top:' + R.pos[1] + '%"><span class="mk-dot">' + (open ? (me ? '家' : '门') : '锁') + '</span><span class="mk-lab"><b>' + label + '</b><small>' + (open ? (me ? '你的基地：展示精灵、摆放摆件' : inside ? '● 主人在家 · 点击拜访' : '点击拜访') : '读完「陆羽茶室」支线后开放') + '</small></span></button>';
    }).join('');
  }
  // Threego 房间里固定展示：LV8 小胖虎 + LV7 的「被玩家主宠克制的那只初始精灵」
  function weakStarter() {
    var my = acc.starter && SPMAP[acc.starter].types[0];
    return STARTERS.filter(function (sid) { return sid !== acc.starter && my && eff(my, SPMAP[sid].types[0]) > 1; })[0] || STARTERS.filter(function (sid) { return sid !== acc.starter; })[0];
  }
  /* ---------- 朋友回家：Threego / Dr.黄 / Bttp 每天在随机时段回房间，对话后可以对战 ----------
   * 时段和携带的精灵都用「北京时间的日期」做种子算出来，所有玩家同一天看到的一样（全服共通）。
   * 精灵等级 = 玩家出战配队平均等级 −5 / 0 / +5（三个等级随机分给三只）。电脑操作为白银段位水平。
   * 胜利奖励 3000 累积经验，每个人每天最多领一次。 */
  // 朋友们的房间：NPC 资料和每天的安排在 js/engine/pve.js（服务器和浏览器共用，2026-10-25）
  var NPC_WIN_EXP = PVE.NPC_WIN_EXP, NPC_HOURS = PVE.NPC_HOURS, NPC_FROM = PVE.NPC_FROM, NPC_TO = PVE.NPC_TO, NPC_AI_RANK = PVE.NPC_AI_RANK, NPC = PVE.NPC, NPC_SECRET = PVE.NPC_SECRET, NPC_POOL = PVE.NPC_POOL;
  function bjNow() { return new Date(Date.now() + 8 * 3600e3); }
  function bjDay() { return PVE.bjDay(Date.now()); }
  function seeded(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h = (h + 0x6D2B79F5) | 0; var t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function npcPlan(k, day) { return PVE.npcPlan(k, day || bjDay()); }
  function npcHome(k) { if (!NPC[k]) return false; var P = npcPlan(k), d = bjNow(), h = d.getUTCHours() + d.getUTCMinutes() / 60; return h >= P.start && h < P.end; }
  function npcWon(k) { return !!(acc.npcWin && acc.npcWin.d === bjDay() && acc.npcWin[k]); }
  function teamAvgLv() {
    var t = (acc.teams[acc.active] || []).map(mon).filter(Boolean); if (!t.length) t = acc.mons;
    return t.length ? Math.round(t.reduce(function (a, m) { return a + m.lv; }, 0) / t.length) : START_LV;
  }
  function npcTeam(k) {
    var avg = teamAvgLv();
    return npcPlan(k).team.map(function (x) { var lv = Math.max(1, Math.min(100, avg + x.rel)); var o = storyMon({ sid: x.sid, lv: lv, moves: [], nat: x.nat }); delete o.u; delete o.hl; return o; });
  }
  function npcArt(k, face) { var N = NPC[k]; return CHARS[(face ? N.img + '_' + face : N.img)] || CHARS[N.img]; }
  function npcTalk(k) {
    if (!npcHome(k)) { toast(NPC[k].name + ' 刚刚出门了。'); renderRoom(); return; }
    var N = NPC[k], L = N.lines[Math.floor(Math.random() * N.lines.length)], won = npcWon(k);
    var d = document.createElement('div'); d.className = 'soc-dlg npc-dlg';
    d.innerHTML = '<div class="soc-box npc-box" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span>' +
      '<img class="npc-face" src="' + npcArt(k, L[0]) + '" alt="' + esc(N.name) + '"><div class="npc-say"><span class="step">' + esc(N.name) + '</span><p class="npc-line">' + esc(fill(L[1])) + '</p>' +
      '<p class="hint">' + esc(N.name) + ' 会带 3 只精灵，实力与你相当。' + (won ? '今天已经领过 ' + esc(N.name) + ' 的胜利奖励了，还可以继续切磋。' : '获胜可得 ' + fmt(NPC_WIN_EXP) + ' 累积经验（每天一次）。') + '</p>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-npcx="1">下次再说</button><button type="button" class="btn primary" data-npcgo="1">开始对战</button></div></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-npcx]')) { d.remove(); return; }
      if (e.target.closest('[data-npcgo]')) { d.remove(); npcFight(k); }
    });
  }
  function npcFight(k) {
    if (!npcHome(k)) { toast(NPC[k].name + ' 刚刚出门了。'); renderRoom(); return; }
    if (srvMode()) return pveRemote('npc', { k: k }, { bg: BG.tea_p, back: NPC[k].name + ' 的房间' }, function (e, res) {
      var N = NPC[k], msg = '', r = e && e.rep;
      if (r && r.res === 'win') msg = r.exp ? '击败了 ' + N.name + '！累积经验 +' + fmt(r.exp) + '，已放进经验背包。' : '又赢了 ' + N.name + '！今天的胜利奖励已经领过了，明天再来。';
      else if (r && r.res === 'lose') msg = N.name + '：嘿嘿，下次再来挑战吧！';
      else if (res === 'void') msg = '这场对战作废了。';
      save();
      ex.fighting = false; document.body.classList.remove('story-fight');
      ex.view = 'room'; ex.room = k; ex.area = '天门';
      $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
      renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
      if (msg) toast(msg);
    });
    var N = NPC[k], team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
    if (!team.length) team = acc.mons.slice(0, 1);
    team = team.slice(0, TEAM_SIZE);
    var a = npcTeam(k);
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight'); syncBattle();
    $('pg-explore').hidden = true; $('pg-arena').hidden = false;
    window.HSBATTLE.start({ kind: 'npc', p: team.map(storyMon), a: a, foe: N.name, bg: BG.tea_p, back: N.name + ' 的房间', ai: rankAI(NPC_AI_RANK),
      onEnd: function (res, seen, downs) {
        var msg = '';
        (downs || []).forEach(function (x) { seeMon(x.id, x.lv); });
        if (res === 'win') {
          if (!npcWon(k)) {
            if (!acc.npcWin || acc.npcWin.d !== bjDay()) acc.npcWin = { d: bjDay() };
            acc.npcWin[k] = 1; earn('npc', bjDay() + ':' + k, { exp: NPC_WIN_EXP });
            msg = '击败了 ' + N.name + '！累积经验 +' + fmt(NPC_WIN_EXP) + '，已放进经验背包。';
          } else msg = '又赢了 ' + N.name + '！今天的胜利奖励已经领过了，明天再来。';
        } else if (res === 'lose') msg = N.name + '：嘿嘿，下次再来挑战吧！';
        save();
        ex.fighting = false; document.body.classList.remove('story-fight');
        ex.view = 'room'; ex.room = k; ex.area = '天门';
        $('pg-arena').hidden = page !== 'arena'; $('pg-explore').hidden = page !== 'explore';
        renderTop(); syncBattle(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
        if (msg) toast(msg);
      } });
  }
  // 房间里固定展示的精灵：Threego 是小胖虎和被玩家主宠克制的初始精灵，Dr.黄 是董之盾（至高之盾的一阶）
  function roomShow(k) { return k === 't' ? [{ sid: 'tagore', lv: 8 }, { sid: weakStarter(), lv: 7 }] : k === 'h' ? [{ sid: 'aegis', lv: 10 }] : []; }
  function renderRoom() {
    var R = ROOMS.filter(function (x) { return x.k === ex.room; })[0], list = roomShow(R.k);
    var figs = list.map(function (x, i) {
      var f = form(x), p = HOME_POS[i];
      return '<div class="hm-fig" data-csid="' + x.sid + '" data-cst="' + (f.stage || 0) + '" data-cctx="home" style="left:' + p[0] + '%;top:' + p[1] + '%"><button type="button" class="hm-poke" data-hpoke="1" aria-label="摸摸' + esc(f.name) + '"><img src="' + f.img + '" alt=""></button><span class="hm-tag">' + esc(f.name) + ' · LV' + x.lv + '</span></div>';
    }).join('');
    var N = NPC[R.k], inside = N && npcHome(R.k), won = N && npcWon(R.k);
    $('pg-explore').innerHTML = '<section class="ship-interior ship-room-page"><div class="crumb"><button type="button" class="btn ghost" id="home-back">‹ 返回大厅</button><b class="home-name">' + R.n + '</b></div>' +
      '<div class="home-room"><img class="home-bg" src="' + BG.tea_p + '" alt="' + R.n + '">' + figs +
      (inside ? '<button type="button" class="npc-stand" data-npctalk="' + R.k + '" aria-label="和 ' + esc(N.name) + ' 对话"><img src="' + npcArt(R.k) + '" alt=""><span class="npc-bubble">！</span></button>' : '') +
      (list.length || inside ? '' : '<p class="home-empty">房间的主人不在，这里还没有展示精灵。</p>') + '</div>' +
      (N ? '<div class="tea-bar npc-bar"><span class="tape l"></span><div class="tea-txt"><b>' + (inside ? esc(N.name) + ' 在家' : esc(N.name) + ' 不在房间里') + '</b>' +
        (inside ? '<p class="tea-left">今天的胜利奖励：<b>' + (won ? '已领取' : '未领取') + '</b></p>' : '<p class="hint">' + esc(N.away) + '</p>') + '</div>' +
        '<button type="button" class="btn primary" data-npctalk="' + R.k + '"' + (inside ? '' : ' disabled') + '>' + (inside ? '对话' : '不在家') + '</button></div>' : '') +
      '</section>';
  }
  function saveHomeName() {
    var ip = $('home-name'); if (!ip) return;
    var v = Array.from(ip.value.trim()).slice(0, 10).join('');
    if (!v) { toast('名字不能为空。'); return; }
    var contentErr = CONTENT.error(v, '基地名字');
    if (contentErr) { toast(contentErr); return; }
    home().name = v; save(); ex.homeEdit = false; renderHome(); toast('基地改名为「' + v + '」。');
  }
  function toggleHomeMon(u) {
    var H = home(), i = -1;
    H.mons.forEach(function (x, k) { if (x.u === u) i = k; });
    if (i >= 0) {
      txRun('home', { a: 'out', u: u }, function (res) {   // 走交易（grow.js）：经验由服务器按展示时间算
        var m = mon(u), msg = res.g ? gainMsg(res.g) : null;
        if (res.min >= 60) dailyNote('home');   // 进度由交易加（grow.js）
        renderHome(); renderRes();
        toast(form(m).name + ' 回来了（展示了 ' + durText(res.min) + '）。' + (msg || '展示时间太短，还没有获得经验。'));
      });
      return;
    }
    if (H.mons.length >= homeMax()) return;
    txRun('home', { a: 'in', u: u }, function () { renderHome(); });
  }
  $('pg-explore').addEventListener('keydown', function (e) { if (e.target.id === 'home-name') { if (e.key === 'Enter') { e.preventDefault(); saveHomeName(); } else if (e.key === 'Escape') { ex.homeEdit = false; renderHome(); } } });

  /* ---------- 任务：主线 / 支线 / 世界 ---------- */
  var MAIN_Q = CHAPTERS.reduce(function (ids, C) { return ids.concat(C.sites); }, []);
  var SIDE_Q = Object.keys(SITES).filter(function (id) { var S = SITES[id]; return S.side && !S.event && S.chapter.indexOf('世界任务') !== 0 && id !== 'dexApprentice' && id !== 'rare_r'; }).concat('w_dex');
  var WQ = [
    { id: 'w_travel', site: 'travelcat' },
    { id: 'w_yado', site: 'iceYado' },
    { id: 'w_barren', site: 'barrenMys' },
    { id: 'w_dex', site: 'dexApprentice' }
  ];
  var XMAS_Q = {
    x_cabin: { n: '敲响城堡大门', after: 'helenaArrival', where: '圣诞城堡', d: '带上巴洛，去敲一敲海伦娜星城堡的大门。', done: function () { return CHRISTMAS.sceneOpen(acc, 1); }, go: function () { HSACC.goHelena(0); } },
    x_gifts: { n: 'Vanber 的圣诞任务', after: 'x_cabin', where: '秘密小屋', d: '完成 Vanber 交给你的每日任务，领取圣诞铃铛、拐杖糖和全部完成礼包。', open: function () { return CHRISTMAS.sceneOpen(acc, 1); }, done: function () { return CHRISTMAS.read(acc, Date.now()).all; }, go: function () { goChristmas('gifts'); } },
    x_shop: { n: '杂货铺角落的管道', after: 'x_gifts', where: 'Threego 的杂货铺', d: '先完成 Vanber 的一项任务，再去杂货铺解开管道谜题。', open: function () { return CHRISTMAS.sceneOpen(acc, 2); }, done: function () { return CHRISTMAS.wonderOpen(acc); }, go: function () { HSACC.goHelena(2); } },
    x_knight: { n: '讨伐鲁普雷希特骑士', after: 'x_shop', where: '圣诞仙境', d: '击败骑士的召唤精灵，初次获胜后听听四位伙伴的建议。', open: function () { return CHRISTMAS.wonderOpen(acc); }, done: function () { return HIGHLAND.ready(acc); }, go: function () { HSACC.goWonderland(); } },
    x_highland: { n: '高地之王', after: 'x_knight', where: '格伦高地', d: '和四位伙伴交谈后前往格伦高地。累计对莫格伦造成 5,000 点伤害，继续调查命运的线索。', open: function () { return HIGHLAND.ready(acc); }, done: function () { return HIGHLAND.snowOpen(acc); }, go: function () { if (HIGHLAND.open(acc)) HSACC.goHighland(); else HSACC.goWonderland(); } },
    x_rank: { n: '排位赛季 · 圣诞奖励', after: 'xiaogan', where: '竞技对战', d: '圣诞活动期间参加平衡排位，胜利可获 20 个拐杖糖，失败或平局可获 10 个。', open: function () { return arenaOpen(); }, done: function () { return false; }, go: function () { HSACC.goRank(); } },
    x_snow: { n: '来堆雪人吧！', after: 'x_highland', where: '格伦高地', d: '完成命运线索的剧情后，在限时拼图中堆出雪人，收集雪晶石。', open: function () { return HIGHLAND.snowOpen(acc); }, done: function () { return HIGHLAND.snowDone(acc, Date.now()); }, go: function () { goChristmas('snow'); } }
  };
  var STORY_TABS = [['tree', '剧情树'], ['main', '主线任务'], ['side', '支线任务'], ['world', '世界任务'], ['event', '活动任务']];
  var QLAB = { lock: '未解锁', todo: '可进行', doing: '进行中', claim: '可领取', done: '已完成' };

  function questRankData() {
    var data = {};
    try { ['hs-rank-v1', 'hs-rank-history-v1'].forEach(function (k) { data[k] = localStorage.getItem(k); }); } catch (e) {}
    return data;
  }
  function wq(id) { return WQ.find(function (W) { return W.id === id; }); }
  function qClaimed(id) { return !!(acc.quests && acc.quests[id]); }
  function qSite(id) { var W = wq(id); return XMAS_Q[id] || SITES[W ? W.site : id]; }
  function qCategory(id) { return XMAS_Q[id] || SITES[id] && SITES[id].event ? 'event' : id === 'w_dex' ? 'side' : wq(id) ? 'world' : SITES[id].side ? 'side' : 'main'; }
  function qCategoryName(id) { return STORY_TABS.find(function (T) { return T[0] === qCategory(id); })[1]; }
  function qState(id) {
    var W = wq(id), E = XMAS_Q[id];
    if (E) {
      if (!prog('helenaArrival').done || (E.open && !E.open())) return 'lock';
      if (E.done()) return 'done';
      if (id === 'x_gifts' && CHRISTMAS.claimable(acc, Date.now())) return 'claim';
      return 'doing';
    }
    var site = W ? W.site : id, pr = prog(site);
    if (pr.done) {
      if (W) return qClaimed(id) ? 'done' : 'claim';
      if (id === 'rare' && !prog('rare_r').done || id === 'flora2' && spareN() < SPARE_N) return 'doing';
      return 'done';
    }
    if (!unlocked(site)) return 'lock';
    return pr.at > 0 ? 'doing' : 'todo';
  }
  function qList(tab) {
    if (tab === 'main') return MAIN_Q;
    if (tab === 'side') return SIDE_Q;
    if (tab === 'event') return (mmLive() || prog('mmTrial').done ? ['mmTrial'] : []).concat('helenaArrival', Object.keys(XMAS_Q).filter(function (id) { return id !== 'x_rank' || CHRISTMAS.RANK_EVENT.enabled; }));
    if (tab === 'world') return WQ.filter(function (W) { return W.id !== 'w_dex' && (W.id !== 'w_barren' || bossVisible('barren')); }).map(function (W) { return W.id; });
    return [];
  }
  function qTodo(tab) {
    if (tab === 'daily') return dailyClaimable();
    if (tab === 'path') return QST.pathState(acc, questRankData()).filter(function (L) { return L.open && L.done && !L.claimed; }).length;
    return qList(tab).filter(function (id) { var st = qState(id); return st === 'todo' || st === 'doing' || st === 'claim'; }).length;
  }
  function qName(id) { var E = XMAS_Q[id]; return E ? E.n : qSite(id).chapter.split(' · ')[1]; }
  function qWhere(id) {
    var E = XMAS_Q[id]; if (E) return '海伦娜星 · ' + E.where;
    var S = qSite(id);
    return planetOf(S.planet).name + ' · ' + (S.dept ? DEPTS[S.dept][0] : S.name);
  }
  function qArrow(action, target, label) {
    return '<button type="button" class="btn ghost q-arrow" data-' + action + '="' + esc(target) + '" aria-label="指引：' + esc(label) + '" title="前往">→</button>';
  }
  function questActivityRoute(kind) {
    var routes = { signin: 'signin', rankPlay: 'rank', rankWin: 'rank', arena: 'arena', sandbox: 'sandbox', brawl: 'brawl', brawlWin: 'brawl', home: 'home', boss: 'bosshub' };
    return routes[kind] || (prog('flora1').done ? 'flora:grass' : PVE.helenaOpen(acc) ? 'helena' : 'story:board');
  }
  // 一个任务的完整信息：状态、步骤（ok 已完成，p 进度文字）、奖励、介绍、未开放原因
  function qInfo(id) {
    var W = wq(id), E = XMAS_Q[id], st = qState(id), site = W ? W.site : id, S = qSite(id);
    if (E) {
      var prior = E.after;
      while (XMAS_Q[prior] && qState(prior) === 'lock') prior = XMAS_Q[prior].after;
      var eventSteps = [{ t: E.d, ok: st === 'done', quest: st === 'lock' && XMAS_Q[prior] ? prior : st === 'lock' ? null : id,
        go: st === 'lock' && !XMAS_Q[prior] ? 'story:' + prior : null }];
      if (id === 'x_gifts' && st !== 'lock') {
        var r = CHRISTMAS.read(acc, Date.now());
        eventSteps = CHRISTMAS.TASKS.map(function (t) {
          var n = Math.min(t.n, r.progress[t.id] || 0);
          return { t: t.t, ok: n >= t.n, p: n + ' / ' + t.n, go: questActivityRoute(t.kind) };
        });
      }
      if (id === 'x_highland' && st !== 'lock') {
        var h = HIGHLAND.read(acc), damage = Math.min(h.total || 0, HIGHLAND.FATE_DAMAGE);
        eventSteps = [
          { t: '听完四位伙伴的对话，打开前往格伦高地的路', ok: HIGHLAND.open(acc), quest: id },
          { t: '在高地试炼中累计造成 5,000 点伤害', ok: damage >= HIGHLAND.FATE_DAMAGE, p: fmt(damage) + ' / 5,000', quest: HIGHLAND.open(acc) ? id : null },
          { t: '邀请高地之王同行，读完命运线索的剧情', ok: HIGHLAND.snowOpen(acc), quest: HIGHLAND.fateReady(acc) ? id : null }
        ];
      }
      return { st: st, steps: eventSteps, desc: E.d, need: st === 'lock' ? '沿剧情树推进圣诞活动。' : '' };
    }
    var pr = prog(site), desc = S.d, R = W ? RW.QUEST[id] : S.reward, need = '';
    var steps = [{ t: '读完剧情「' + qName(id) + '」', ok: pr.done, quest: st === 'lock' ? null : id }];
    if (id === 'flora1') desc += ' 到达盐碱地后，打开小地图确认着陆点。';
    if (id === 'flora2') steps.push({ t: '打开小地图，在丛林或草甸把野生精灵打到只剩 1 点体力', ok: spareN() >= SPARE_N, p: Math.min(spareN(), SPARE_N) + ' / ' + SPARE_N, go: pr.done ? 'flora:map' : null });
    if (id === 'rare') {
      steps = [{ t: '在学院部听 Bttp 说明任务', ok: pr.done, quest: st === 'lock' ? null : id }, { t: '去野外寻找一种稀有精灵', ok: prog('rare_r').done || !!rareOwned(), go: pr.done ? 'flora:forest' : null }, { t: '回到学院部向 Bttp 汇报', ok: prog('rare_r').done, go: pr.done && rareOwned() ? 'story:rare_r' : null }];
      R = SITES.rare_r.reward;
    }
    if (id === 'w_dex') steps.unshift({ t: '在黄冈秘鉴中点亮 3 类精灵', ok: pr.done || qClaimed(id) || litCount() >= 3, p: Math.min(3, litCount()) + ' / 3', go: prog('academy').done ? 'dex' : null });
    if (st === 'lock') {
      var prior = S.after && !prog(S.after).done;
      need = prior ? '先读完「' + SITES[S.after].chapter.split(' · ')[1] + '」。' : S.needText;
      var prereq = { flora3: 'flora:map', flora4: 'story:travelcat', flora7: 'task:flora', kb7: 'task:kamble', tiger2: 'boss:tiger:0', fl_chal2: 'challenge:flora', hiddenSk: 'bag', mingming: 'dex', brawl: 'flora:grass', draft: 'flora:map' };
      if (need && (id !== 'w_dex' || prior)) steps.unshift({ t: need, ok: false, go: prior ? 'story:' + S.after : prereq[id] });
    }
    return { W: W, st: st, steps: steps, R: R, desc: desc, need: need };
  }
  function qDetail(id) {
    if (!id) return '<p class="empty-note">点选一项任务，查看剧情和前往方式。</p>';
    var I = qInfo(id), W = I.W, E = XMAS_Q[id], st = I.st, steps = I.steps;
    var rw = I.R ? rwList(I.R) : [];
    if (UNLOCK[id]) rw.push('开放「' + UNLOCK[id] + '」');
    var cur = steps.find(function (x) { return !x.ok; });
    var action = st === 'claim' && W ? '<button type="button" class="btn primary" data-qclaim="' + id + '">领取奖励</button>' :
      E && (st === 'claim' || id === 'x_gifts' && st === 'doing') ? '<button type="button" class="btn primary" data-qgo="' + id + '">查看圣诞奖励</button>' :
      st === 'done' && !W && !E ? '<button type="button" class="btn ghost" data-qgo="' + id + '">前往重温</button>' : '';
    var CH = chapterOf(id);
    return '<div class="q-detail-head"><span class="q-kind">' + esc(qCategoryName(id) + (CH ? ' · ' + CH.n : '')) + '</span><span class="q-st ' + st + '">' + QLAB[st] + '</span></div>' +
      '<h3 class="q-title">' + esc(qName(id)) + '</h3><p class="q-place">' + esc(qWhere(id)) + '</p><p>' + esc(I.desc) + '</p>' +
      '<ol class="q-steps">' + steps.map(function (x) {
        return '<li class="' + (x.ok ? 'ok' : x === cur && st !== 'lock' ? 'cur' : '') + '"><span class="qs-dot">' + (x.ok ? '✓' : '') + '</span><span>' + esc(x.t) + '</span>' +
          (x.p ? '<b class="qs-p">' + esc(x.p) + '</b>' : '') + (!x.ok && x.go ? qArrow('qpathgo', x.go, x.t) : !x.ok && x.quest ? qArrow('qgo', x.quest, x.t) : '') + '</li>';
      }).join('') + '</ol>' +
      (E && I.need ? '<p class="hint red">' + esc(I.need) + '</p>' : '') +
      (rw.length ? '<p class="q-rw">' + rw.map(function (x) { return '<span class="chip">' + esc(x) + '</span>'; }).join(' ') + (st === 'done' && (W || prog(id).rewarded) ? '<span class="hint">（已领取）</span>' : '') + '</p>' : '') +
      '<div class="q-act">' + action + '</div>';
  }
  function questPick(ids) {
    var pick = null;
    ['claim', 'doing', 'todo', 'done'].some(function (st) {
      var matches = ids.filter(function (id) { return qState(id) === st; });
      if (!matches.length) return false;
      pick = st === 'done' ? matches[matches.length - 1] : matches[0];
      return true;
    });
    return pick;
  }
  function questNode(id, tree) {
    var st = qState(id), on = id === ex.qsel;
    return '<button type="button" class="q-item ' + st + (on ? ' sel' : '') + '" data-q="' + id + '" aria-pressed="' + on + '"><span class="qi-n">' + esc(qName(id)) + '</span>' +
      '<span class="qi-w">' + esc(tree && qCategory(id) !== 'main' ? qCategoryName(id) : qWhere(id)) + '</span><span class="q-st ' + st + '">' + QLAB[st] + '</span></button>';
  }
  function questTreeBranches(ids, roots) {
    var branches = {};
    ids.forEach(function (id) {
      var after = qSite(id).after;
      var parent = WQ.find(function (W) { return W.site === after; });
      if (parent) after = parent.id;
      if (roots && ids.indexOf(after) < 0) { roots.push(id); return; }
      (branches[after] || (branches[after] = [])).push(id);
    });
    return branches;
  }
  function questTree(sections, branches, story) {
    var folds = ex.qFolds || (ex.qFolds = {});
    function toggle(key, label) {
      return '<button type="button" class="q-tree-toggle" data-qfold="' + key + '" aria-controls="' + key +
        '" aria-expanded="' + !folds[key] + '" aria-label="' + esc(label + '的下级任务') + '" title="展开或折叠下级任务"></button>';
    }
    function leaf(id) {
      var child = branches[id], key = 'q-branch-' + id;
      return '<li class="q-tree-point"><div class="q-tree-row">' + questNode(id, true) + (child ? toggle(key, qName(id)) : '') + '</div>' +
        (child ? '<ul class="q-branches" id="' + key + '"' + (folds[key] ? ' hidden' : '') + '>' + child.map(leaf).join('') + '</ul>' : '') + '</li>';
    }
    return '<div class="q-tree' + (story ? ' q-story-tree' : '') + '">' + (story ? '' : '<div class="q-tree-title">活动树</div>') + sections.map(function (C) {
      var key = 'q-chapter-' + C.id;
      return '<section><header class="q-tree-heading"><h3>' + esc(C.n) + '</h3>' + toggle(key, C.n) + '</header><ol class="q-spine" id="' +
        key + '"' + (folds[key] ? ' hidden' : '') + '>' + C.sites.map(leaf).join('') + '</ol></section>';
    }).join('') + '</div>';
  }
  function activityTree(ids) {
    var roots = [], branches = questTreeBranches(ids, roots);
    var inChristmas = function (id) { return id === 'helenaArrival' || !!XMAS_Q[id]; };
    var sections = roots.filter(function (id) { return !inChristmas(id); }).map(function (id) {
      return { id: 'activity-' + id, n: qName(id), sites: [id] };
    });
    var christmas = roots.filter(inChristmas);
    if (christmas.length) sections.push({ id: 'christmas-activity', n: '海伦娜星 · 圣诞活动', sites: christmas });
    return questTree(sections, branches, false);
  }
  function questRows(tab, ids) {
    var last;
    return ids.map(function (id) {
      var C = tab === 'main' && chapterOf(id), head = '';
      if (C && C !== last) {
        last = C;
        head = '<div class="q-chap"><b>' + esc(C.n) + '</b><span>' + (chapterGot(C.id) ? '已通关' : C.wip ? '未完待续' : '') + '</span><small>' + esc(rwList(C.reward).join(' · ')) + '</small></div>';
      }
      return head + questNode(id, false);
    }).join('');
  }
  function questPath() {
    var levels = QST.pathState(acc, questRankData());
    var current = levels.find(function (L) { return L.level.n === ex.qlevel; }) ||
      levels.find(function (L) { return L.open && !L.claimed; }) || levels[levels.length - 1];
    ex.qlevel = current.level.n;
    var stage = current.level, total = current.steps.length;
    var nav = levels.map(function (L) {
      return '<button type="button" class="q-level' + (L === current ? ' on' : '') + '" data-qlevel="' + L.level.n + '" aria-pressed="' + (L === current) + '"><small>LEVEL ' + L.level.n + '</small><b>' +
        esc(L.level.name) + '</b><span>' + (L.claimed ? '已领大奖' : !L.open ? '未解锁' : L.done ? '大奖可领' : L.n + ' / ' + L.steps.length) + '</span></button>';
    }).join('');
    var steps = current.steps.map(function (S) {
      return '<li class="q-objective' + (S.done ? ' done' : '') + '"><span class="qs-dot" aria-hidden="true">' + (S.done ? '✓' : '') + '</span><div><b>' + esc(S.spec.label) +
        '</b><small>' + esc(rwList(S.spec.reward).join(' · ')) + '</small></div><span class="q-objective-progress">' +
        (S.unavailable ? '章节未完结' : S.paid ? '已发放' : S.done && !current.open ? '已达成' : S.value + ' / ' + S.spec.target) + '</span>' +
        (current.open && !S.done && !S.unavailable ? qArrow('qpathgo', S.spec.to, S.spec.label) : '') + '</li>';
    }).join('');
    return '<div class="q-path"><nav class="q-level-nav" aria-label="挑战阶段">' + nav + '</nav><div class="q-path-body" data-qscroll="path"><div class="q-stage-head"><div><small>LEVEL ' +
      stage.n + '</small><h3>' + esc(stage.name) + '</h3></div><b>' + current.n + ' / ' + total + '</b></div><progress value="' + current.n + '" max="' + total + '" aria-label="本阶段目标进度"></progress>' +
      (!current.open ? '<p class="hint">完成上一阶段的所有目标后开放。已达成的目标会计入。</p>' : '') + '<ul class="q-objectives">' + steps + '</ul></div>' +
      '<footer class="q-stage-prize"><span>' + H.itemIcon('g_core') + '<b>阶段大奖 · 圣晶石 ×' + stage.reward.items.g_core + '</b></span><button type="button" class="btn primary" data-qstageclaim="' +
      stage.n + '"' + (!current.open || !current.done || current.claimed ? ' disabled' : '') + '>' + (current.claimed ? '已领取' : '领取阶段大奖') + '</button></footer></div>';
  }
  function renderQuests() {
    var body = $('quest-body'); if (!body) return;
    var tab = ex.qtab || 'tree', story = tab !== 'path' && tab !== 'daily';
    var groups = [['tree', '剧情任务', story, 0], ['path', '挑战任务', tab === 'path', qTodo('path')], ['daily', '每日任务', tab === 'daily', qTodo('daily')]].map(function (t) {
      return '<button type="button" data-qtab="' + t[0] + '" aria-pressed="' + t[2] + '">' + t[1] + (t[3] ? ' <i class="q-badge">' + t[3] + '</i>' : '') + '</button>';
    }).join('');
    var tabs = story ? STORY_TABS.map(function (t) {
      var n = t[0] === 'tree' ? 0 : qTodo(t[0]);
      return '<button type="button" class="tab' + (tab === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (tab === t[0]) + '" data-qtab="' + t[0] + '">' +
        t[1] + (n ? ' <i class="q-badge">' + n + '</i>' : '') + '</button>';
    }).join('') : '';
    var scroll = ex.qScroll || (ex.qScroll = {});
    body.querySelectorAll('[data-qscroll]').forEach(function (el) { if (el.offsetParent) scroll[el.dataset.qscroll] = el.scrollTop; });
    var content;
    if (tab === 'path') content = questPath();
    else if (tab === 'daily') content = '<div class="q-daily" data-qscroll="daily">' + dailyHTML(true) + '</div>';
    else {
      var storyBranches = tab === 'tree' ? qList('side').concat(qList('world')) : [];
      var ids = tab === 'tree' ? MAIN_Q.concat(storyBranches) : qList(tab);
      if (ids.indexOf(ex.qsel) < 0) ex.qsel = tab === 'tree' ? MAIN_Q[0] : questPick(ids);
      content = '<div class="q-wrap' + (ex.qmobile ? ' q-mobile-detail' : '') + '"><div class="q-list" data-qscroll="' + tab + '" tabindex="0" aria-label="任务列表">' +
        (tab === 'tree' ? questTree(CHAPTERS, questTreeBranches(storyBranches), true) : tab === 'event' ? activityTree(ids) : questRows(tab, ids)) +
        '</div><article class="detail q-detail" id="q-detail" data-qscroll="detail">' +
        '<button type="button" class="btn ghost q-detail-back" data-qback>‹ 返回列表</button>' + qDetail(ex.qsel) + '</article></div>';
    }
    body.innerHTML = '<nav class="q-groups" aria-label="任务分类">' + groups + '</nav>' + (story ? '<div class="fparts q-tabs" role="tablist">' + tabs + '</div>' : '') + content;
    body.querySelectorAll('[data-qscroll]').forEach(function (el) {
      if (el.dataset.qscroll !== 'detail' && !(el.dataset.qscroll === 'path' && ex.qresetPath)) el.scrollTop = scroll[el.dataset.qscroll] || 0;
    });
    ex.qresetPath = false;
    renderQBadge();
  }
  function questNeed(id) {
    closeQuests();
    if (id === 'flora3') planetMapEnter('flora', null, null, 'map');
    else if (id === 'flora4') guideGo('travelcat', 'story');
    else if (id === 'flora7') planetMapEnter('flora', null, null, 'task');
    else if (id === 'kb7') planetMapEnter('kamble', null, null, 'task');
    else if (id === 'hiddenSk') go('bag');
  }
  function questPathGo(to) {
    closeQuests();
    var q = to.split(':');
    if (q[0] === 'chapter') {
      var C = CHAPTERS.find(function (ch) { return ch.id === q[1]; });
      if (C && !C.wip) questPathGo('story:' + C.sites[C.sites.length - 1]);
    } else if (q[0] === 'story') {
      var id = q[1];
      while (SITES[id].after && !prog(SITES[id].after).done) id = SITES[id].after;
      var target = MAIN_Q.indexOf(id);
      if (target >= 0) id = MAIN_Q.slice(0, target + 1).find(function (k) { return !prog(k).done; }) || id;
      if (SITES[id].need && !unlocked(id) && prog(SITES[id].after).done) { questNeed(id); return; }
      if (SITES[id].planet === 'earth') openEarthStoryPlace(id);
      else guideGo(id, 'story');
    } else if (q[0] === 'flora') {
      if (prog('flora1').done && q[1] === 'map') planetMapEnter('flora', null, null, 'map');
      else if (prog('flora1').done) enterField(q[1], 0);
      else guideGo('flora1', 'story');
    } else if (q[0] === 'boss') {
      var k = q[1], d = +q[2];
      if (!levelOpen(k, d)) {
        if (k === 'tiger') guideGo('tiger', 'story');
        else if (k === 'barren') questPathGo('story:flora7');
        else if (k === 'odo' && levelOpen(k, 0)) questPathGo('boss:odo:0');
        else questPathGo('story:kb8');
        return;
      }
      ex.view = 'boss'; ex.boss = ex.bossK = k; ex.bossD = d; ex.bossFrom = 'hub'; go('explore');
    } else if (q[0] === 'challenge') {
      if (chalOpen()) planetMapEnter(q[1], null, null, 'challenge');
      else guideGo('fl_chal', 'story');
    } else if (q[0] === 'weekly') {
      if (weeklyOpen()) { ex.view = 'wkhub'; go('explore'); }
      else if (levelOpen('tiger', 2)) questPathGo('boss:tiger:2');
      else if (levelOpen('tiger', 1)) questPathGo('boss:tiger:1');
      else if (bossWon('tiger', 0)) guideGo('tiger2', 'story');
      else questPathGo('boss:tiger:0');
    } else if (q[0] === 'tower') { ex.view = 'sites'; ex.planet = 'tower'; go('explore'); }
    else if (q[0] === 'task') planetMapEnter(q[1], null, null, 'task');
    else if (q[0] === 'signin') $('checkin-btn').click();
    else if (q[0] === 'home') HSACC.goHome();
    else if (q[0] === 'helena') HSACC.goHelena(0);
    else if (q[0] === 'bosshub') { ex.view = 'bosshub'; go('explore'); }
    else if (['rank', 'arena', 'brawl', 'sandbox'].indexOf(q[0]) >= 0) {
      if (!arenaOpen()) guideGo('xiaogan', 'story');
      else if (q[0] === 'rank') HSACC.goRank();
      else go('arena', q[0] === 'arena' ? null : q[0]);
    } else go(q[0]);
  }
  function questGo(id) {
    var W = wq(id), E = XMAS_Q[id]; closeQuests();
    if (E) { E.go(); return; }
    if (W) { guideGo(W.site, 'story'); return; }
    if (id === 'mmTrial' && prog(id).done && mmOpen()) { ex.planet = 'station'; ex.view = 'mmArena'; go('explore'); renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }   // 读完活动任务后直接去全息作战场地
    var S = SITES[id]; ex.planet = S.planet;
    if (id === 'fl_chal2') { planetMapEnter('flora', null, null, 'challenge'); return; }
    if (S.planet === 'flora') { guideGo(id, id === 'flora1' && floraMapHint() ? null : id === 'flora2' && prog(id).done && spareN() < SPARE_N ? 'map' : 'story'); return; }
    if (S.fpart === 'story' && planetOf(S.planet).wild) { guideGo(id, 'story'); return; }
    go('explore');
    if (S.dept) { teleport(S.dept); return; }
    if (S.planet === 'earth') {
      if (prog(id).done) { ex.arcTab = 'main'; ex.arcChapter = 'prologue'; ex.view = 'archive'; renderExplore(); }
      else openEarthStoryPlace(id);
      return;
    }
    ex.view = 'sites'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8);
  }
  function claimQuest(id) {
    var W = wq(id); if (!W || qState(id) !== 'claim') return;
    var R = RW.QUEST[id];
    txRun('quest', { id: id }, function () {   // 服务器按它的存档判断（js/engine/quest.js）
      renderRes(); renderQuests();
      toast('完成「' + qName(id) + '」！获得 ' + rwList(R).join('、') + '。');
    });
  }

  /* ---------- 顶栏「任务」：在名字旁边。鼠标移上去看进行中任务的进度，点开是完整的任务面板 ---------- */
  function qAllTodo() { try { return qTodo('main') + qTodo('side') + qTodo('event') + qTodo('world') + qTodo('path') + dailyClaimable(); } catch (e) { return 0; } }
  function renderQBadge() { var b = $('qtop-badge'); if (!b || !ready()) return; var n = qAllTodo(); b.hidden = !n; b.textContent = n > 99 ? '99+' : n; }
  function openQuests(tab) {
    if (!ready()) return;
    hideQPeek();
    if (tab) { ex.qtab = tab; ex.qsel = null; }
    ex.qmobile = false;
    var d = $('quest-dlg');
    if (!d) {
      d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'quest-dlg';
      d.innerHTML = '<div class="soc-box quest-box" role="dialog" aria-modal="true" aria-labelledby="quest-title">' +
        '<header class="quest-head"><h2 id="quest-title">任务</h2><button type="button" class="btn ghost" data-qx="1">关闭</button></header><div id="quest-body"></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', questClick);
    }
    renderQuests();
    syncQuestPath();
  }
  function closeQuests() { var d = $('quest-dlg'); if (d) d.remove(); }
  function questClick(e) {
    var d = $('quest-dlg');
    if (e.target === d || e.target.closest('[data-qx]')) { closeQuests(); return; }
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.qtab) {
      var primary = b.closest('.q-groups');
      ex.qtab = b.dataset.qtab; ex.qsel = null; ex.qmobile = false; renderQuests();
      d.querySelector(primary ? '.q-groups [aria-pressed="true"]' : '.q-tabs .on').focus({ preventScroll: true }); return;
    }
    if (b.dataset.qfold) {
      var branch = $(b.dataset.qfold);
      branch.hidden = !branch.hidden;
      ex.qFolds[b.dataset.qfold] = branch.hidden;
      b.setAttribute('aria-expanded', !branch.hidden);
      return;
    }
    if (b.dataset.qlevel) {
      ex.qlevel = +b.dataset.qlevel; ex.qresetPath = true; renderQuests();
      d.querySelector('[data-qlevel="' + ex.qlevel + '"]').focus({ preventScroll: true }); return;
    }
    if (b.hasAttribute('data-qback')) {
      var wrap = d.querySelector('.q-wrap'); ex.qmobile = false; wrap.classList.remove('q-mobile-detail');
      wrap.querySelector('.q-list').scrollTop = ex.qScroll[ex.qtab || 'tree'] || 0;
      wrap.querySelector('[data-q="' + ex.qsel + '"]').focus({ preventScroll: true }); return;
    }
    if (b.dataset.q) {
      ex.qsel = b.dataset.q; ex.qmobile = true; renderQuests();
      var back = d.querySelector('[data-qback]'), node = d.querySelector('[data-q="' + ex.qsel + '"]');
      (back.offsetParent ? back : node).focus({ preventScroll: true }); return;
    }
    if (b.dataset.qpathgo) { questPathGo(b.dataset.qpathgo); return; }
    if (b.dataset.qstageclaim) {
      b.disabled = true;
      txRun('pathClaim', { n: +b.dataset.qstageclaim }, function (r) {
        renderRes(); renderQuests(); toast('领取了阶段大奖，' + rwList(r.rw).join('、') + '。');
      }, function (err) { b.disabled = false; toast(err || '请稍后重试'); }); return;
    }
    if (b.dataset.qgo) { questGo(b.dataset.qgo); return; }
    if (b.dataset.dclaim) { claimDaily(+b.dataset.dclaim, function () { renderQuests(); if (page === 'log') renderLog(); }); return; }
    if (b.dataset.qclaim) { claimQuest(b.dataset.qclaim); return; }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('quest-dlg')) closeQuests(); });
  // 悬停小窗：只列进行中 / 可领取的任务，每个写出当前这一步和进度
  function qPeekHTML() {
    var rows = [];
    [['main', '主线'], ['side', '支线'], ['event', '活动'], ['world', '世界']].forEach(function (T) {
      qList(T[0]).forEach(function (id) {
        var st = qState(id); if (st !== 'doing' && st !== 'claim') return;
        var I = qInfo(id), done = I.steps.filter(function (x) { return x.ok; }).length, n = I.steps.length;
        var cur = I.steps.filter(function (x) { return !x.ok; })[0];
        var pct = cur && cur.p ? (function () { var m = /(\d+) \/ (\d+)/.exec(cur.p); return m ? +m[1] / +m[2] : done / n; })() : done / n;
        rows.push('<li class="qp-row ' + st + '" data-qpeek="' + id + '"><span class="qp-k">' + T[1] + '</span><b>' + esc(qName(id)) + '</b>' +
          '<span class="qp-step">' + (st === 'claim' ? '已完成，可以领取奖励' : esc(cur ? cur.t : '')) + '</span>' +
          '<span class="qp-bar"><i style="width:' + Math.round((st === 'claim' ? 1 : pct) * 100) + '%"></i></span><em>' + (st === 'claim' ? '可领取' : cur && cur.p ? cur.p : '第 ' + (done + 1) + ' / ' + n + ' 步') + '</em></li>');
      });
    });
    var prizes = qTodo('path');
    if (prizes) rows.unshift('<li class="qp-row claim" data-qpeek="path"><span class="qp-k">挑战</span><b>成长挑战</b><span class="qp-step">' + prizes + ' 份阶段大奖可领取</span></li>');
    var D = daily(), dl = '';
    if (D) {
      var c = D.list.filter(function (t) { return t.c; }).length, ok = D.list.filter(function (t) { return !t.c && t.p >= DAILY[t.id].n; }).length, allBonus = !D.allClaimed && QST.dailyAllReady(acc, Date.now());
      dl = '<li class="qp-row daily' + (ok || allBonus ? ' claim' : '') + '" data-qpeek="daily"><span class="qp-k">每日</span><b>今天的每日任务</b><span class="qp-step">已领取 ' + c + ' 个' + (ok ? '，还有 ' + ok + ' 个可以领取' : '') + (allBonus ? '，额外奖励可领取' : '') + '</span>' +
        '<span class="qp-bar"><i style="width:' + Math.round((c + ok) / D.list.length * 100) + '%"></i></span><em>' + (c + ok) + ' / ' + D.list.length + '</em></li>';
    }
    return '<p class="qp-h"><b>进行中的任务</b><span class="hint">点击打开任务面板</span></p>' +
      (rows.length ? '<ul class="qp-list">' + rows.join('') + dl + '</ul>' : '<ul class="qp-list">' + dl + '</ul><p class="hint qp-none">没有进行中的主线、支线或世界任务。</p>');
  }
  function questUpdateNotice() {
    if (ready() && !ex.mode && !ex.fighting) syncQuestPath();
    if (!ready() || acc.guide && acc.guide.taskUpdate || ex.mode || ex.fighting || destinationLoad || !$('battle').hidden || document.querySelector('.soc-dlg,.cloud-dlg:not([hidden])')) return;
    var d = document.createElement('div'); d.id = 'quest-update'; d.className = 'soc-dlg';
    d.innerHTML = '<section class="soc-box quest-update-box" role="dialog" aria-modal="true" aria-labelledby="quest-update-title"><h2 id="quest-update-title">任务面板更新了</h2>' +
      '<ul><li><b>剧情树与活动树</b>沿主线查看各章节和解锁的支线、世界任务。在「活动任务」里查看圣诞活动的解锁顺序。</li>' +
      '<li><b>成长挑战</b>野外、培养和对战目标归入分级挑战。子任务奖励自动发放，整级完成后可领圣晶石。</li>' +
      '<li><b>旧进度已计入</b>原来的芙罗拉探索目标并入挑战，「见习做题家」现归入支线。</li></ul>' +
      '<div class="soc-foot"><button type="button" class="btn ghost" data-qu-close>知道了</button><button type="button" class="btn primary" data-qu-open>查看任务</button></div></section>';
    document.body.appendChild(d);
    function close(tab) {
      if (!acc.guide) acc.guide = {};
      acc.guide.taskUpdate = 1; save(); d.remove();
      if (tab) openQuests('tree');
    }
    d.addEventListener('click', function (e) { if (e.target.closest('[data-qu-open]')) close(true); else if (e.target.closest('[data-qu-close]')) close(false); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(false); } });
    d.querySelector('[data-qu-open]').focus();
  }
  var questPathSyncAt = 0;
  function syncQuestPath() {
    var now = Date.now();
    if (txBusy || now < questPathSyncAt) return;
    questPathSyncAt = now + 15000;
    if (!QST.pathState(acc, questRankData()).some(function (L) {
      return L.open && L.steps.some(function (S) { return S.done && !S.paid; });
    })) return;
    txRun('pathSync', {}, function () { renderRes(); renderQuests(); }, function () {});
  }
  setInterval(questUpdateNotice, 1100);
  var qPeekT = 0;
  function showQPeek() {
    if (!ready() || $('quest-dlg')) return;
    clearTimeout(qPeekT);
    var p = $('qtop-pop'); p.innerHTML = qPeekHTML(); p.hidden = false;
  }
  function hideQPeek() { clearTimeout(qPeekT); var p = $('qtop-pop'); if (p) p.hidden = true; }
  if ($('qtop-wrap')) {
    var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
    $('qtop-wrap').addEventListener('mouseenter', function () { if (canHover) showQPeek(); });
    $('qtop-wrap').addEventListener('mouseleave', function () { qPeekT = setTimeout(hideQPeek, 150); });
    $('qtop-btn').addEventListener('click', function () { openQuests(); });
    $('qtop-pop').addEventListener('click', function (e) {
      var r = e.target.closest('[data-qpeek]'); if (!r) { openQuests(); return; }
      var id = r.dataset.qpeek;
      if (id === 'daily' || id === 'path') { openQuests(id); return; }
      ex.qtab = qCategory(id); ex.qsel = id; openQuests();
    });
  }

  $('pg-explore').addEventListener('click', function (e) {
    if (ex.mode === 'replay' && $('vn')) { vnClick(e); return; }
    if (e.target.classList.contains('planet-challenge-dialog')) { planetChallengeClose(); return; }
    if (e.target.classList.contains('planet-helper-dialog')) { PM.helpers = false; renderField(); return; }
    if (e.target.classList.contains('planet-panel')) { PM.panel = null; PM.helpers = false; renderField(); return; }
    var b = e.target.closest('button, .dept.open, [data-deck-floor]'); if (!b) return;
    if (b.dataset.deckFloor) { teleport(b.dataset.deckFloor); return; }
    if (b.dataset.shipareas) { openShipAreas(b); return; }
    if (b.dataset.labScene != null && ex.region === 'salt' && prog('flora7').done) { enterField('salt', +b.dataset.labScene); return; }
    if (b.dataset.mapPanel) {
      if (b.dataset.mapPanel === 'scroll' && !planetLabScrollOpen()) return;
      if (b.dataset.mapPanel === 'map') planetAtlasOpen();
      PM.panel = b.dataset.mapPanel; PM.helpers = false; PM.challenge = null; PM.story = null; PM.storyScroll = 0; renderField(); return;
    }
    if (b.hasAttribute('data-map-vortex') && PM.panel === 'map' && ex.planet === 'flora' && prog('flora7').done) { PM.atlasMiasma = !PM.atlasMiasma; renderField(); return; }
    if (b.dataset.mapStory && PM.panel === 'story') {
      var PStory = planetOf(ex.planet), storyIds = PStory.storyIds || PStory.sites || [], storyBody = $('pg-explore').querySelector('.planet-panel-story .planet-panel-body');
      if (storyIds.indexOf(b.dataset.mapStory) < 0) return;
      PM.storyScroll = storyBody ? storyBody.scrollTop : 0; PM.story = b.dataset.mapStory; renderField();
      storyBody = $('pg-explore').querySelector('.planet-panel-story .planet-panel-body'); if (storyBody) storyBody.scrollTop = 0;
      var storyBack = $('pg-explore').querySelector('[data-map-story-back]'); if (storyBack) storyBack.focus({ preventScroll: true });
      return;
    }
    if (b.dataset.mapStoryBack) { planetStoryBack(); return; }
    if (b.dataset.mapClose) { PM.panel = null; PM.helpers = false; renderField(); return; }
    if (b.dataset.mapChallengeClose) { planetChallengeClose(); return; }
    if (b.dataset.mapChallenge && PM.panel === 'challenge' && chalOpen()) { PM.challenge = b.dataset.mapChallenge; PM.helpers = false; renderField(); return; }
    if (b.dataset.mapChal != null && PM.panel === 'challenge' && chalOpen()) {
      var challengeIndex = +b.dataset.mapChal; if (!CHAL[ex.planet] || !CHAL[ex.planet][challengeIndex]) return;
      ex.chalP = ex.planet; ex.chal = challengeIndex; PM.challenge = 'level'; PM.helpers = false; renderField(); return;
    }
    if (b.dataset.mapHelper && PM.challenge === 'level') { if (ex.hpError) loadHelpers(true); PM.helpers = true; renderField(); return; }
    if (b.dataset.mapHelperClose) { PM.helpers = false; renderField(); return; }
    if (b.hasAttribute('data-map-helper-next') && PM.helpers) {
      if (!b.disabled && chalLevelOpen(chalP(), ex.chal)) openLineup(chalP(), ex.chal, true);
      return;
    }
    if (b.dataset.mapExit) { PM.panel = null; PM.helpers = false; ex.starMap = 'mayar'; ex.view = 'planets'; renderExplore(); return; }
    if (b.dataset.mapRid && !b.disabled) { var MR = regionById(b.dataset.mapRid); if (MR && MR.planet === ex.planet && planetMapCan(MR)) enterField(MR.id, +b.dataset.mapScene); return; }
    if (b.dataset.chhelp !== undefined && PM.helpers && !phonePrep()) PM.helpers = false;
    if (chalClick(b)) return;
    if (towerClick(b)) return;
    if (b.dataset.smq) { shipQuickGo(b.dataset.smq); return; }
    if (b.hasAttribute('data-ship-step') && ex.view === 'area') {
      var step = +b.dataset.shipStep;
      if (step === -1 || step === 1) teleport(adjacentDeck(ex.area, step), step);
      return;
    }
    if (b.dataset.area) { teleport(b.dataset.area); return; }
    if (b.dataset.npctalk) { npcTalk(b.dataset.npctalk); return; }
    if (b.dataset.room) { ex.view = 'room'; ex.room = b.dataset.room; ex.area = '天门'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); mysteryRoll('荆楚号 · 陆羽茶室'); return; }
    if (b.dataset.home) { ex.view = 'home'; ex.area = '天门'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); mysteryRoll('荆楚号 · 陆羽茶室'); return; }
    if (b.dataset.endless) { ex.view = 'endless'; ex.planet = 'station'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.summon) { ex.view = 'summon'; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.bosshub) { ex.view = 'bosshub'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.boss) { var BB = BOSSES[b.dataset.boss]; ex.bossFrom = b.dataset.from || null; ex.view = 'boss'; ex.boss = b.dataset.boss; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); mysteryRoll(BB.dept ? '荆楚号 · ' + DEPTS[BB.dept][0] : bossWhere(BB)); return; }
    if (b.hasAttribute('data-boss-guide')) { openBossGuide(); return; }
    if (b.dataset.bossd) { ex.bossK = ex.boss; ex.bossD = +b.dataset.bossd; renderBoss(); $('pg-explore').querySelector('[data-bossd][aria-selected="true"]').focus({ preventScroll:true }); return; }
    if (b.dataset.bossgo) { startBoss(b.dataset.bossgo, +b.dataset.d || 0); return; }
    if (b.dataset.weekly) { ex.wk = (+b.dataset.weekly || 1) - 1; ex.view = 'weekly'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.wkd) { ex.wk = +b.dataset.wkd; renderExplore(); return; }   // 日常挑战里切换难度
    if (b.dataset.weeklygo) { startBoss(curWk().boss, curWk().d, true); return; }
    if (b.dataset.archive) { ex.arcTab = 'main'; ex.arcChapter = null; ex.view = 'archive'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.hasAttribute('data-archive-home')) { ex.arcTab = 'main'; ex.arcChapter = null; renderArchive(); return; }
    if (b.dataset.arcchapter) { var chapter = arcChapter(b.dataset.arcchapter); if (!arcChapterOpen(chapter)) return; ex.arcTab = 'main'; ex.arcChapter = chapter.id; renderArchive(); return; }
    if (b.dataset.arctab) { ex.arcTab = b.dataset.arctab; ex.arcChapter = null; renderArchive(); return; }
    if (b.id === 'arc-back') { arcStop(); ex.view = 'planets'; renderExplore(); return; }
    if (b.dataset.arcmus) { arcMus(b.dataset.arcmus); return; }
    if (b.dataset.arcface) { var af = b.dataset.arcface.split('|'); if (!ex.arcFace) ex.arcFace = {}; ex.arcFace[af[0]] = +af[1]; renderArchive(); return; }
    if (b.dataset.arcplay) { arcStop(); ex.arcQ = []; ex.arc = true; startVN(b.dataset.arcplay, 'replay', $('pg-explore'), true); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.arcgo) {
      var AS = SITES[b.dataset.arcgo]; if (!AS || !unlocked(b.dataset.arcgo)) return;
      ex.arc = false;
      if (AS.planet === 'earth') openEarthStoryPlace(b.dataset.arcgo);
      else if (planetOf(AS.planet).wild) guideGo(b.dataset.arcgo, 'story');
      else { ex.planet = AS.planet; ex.view = AS.dept ? 'area' : 'sites'; if (AS.dept) ex.area = AS.dept; renderExplore(); }
      return;
    }
    if (b.dataset.mmarena) { ex.view = 'mmArena'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.mmgo) { mmStart(b.dataset.mmgo, +b.dataset.d || 0); return; }
    if (b.dataset.goarena) { go('arena'); return; }
    if (b.dataset.mmgacha) { if (ex.mmFrom !== 'holo') ex.mmFrom = 'arena'; ex.view = 'mmGacha'; renderExplore(); return; }
    if (b.dataset.mmdraw) { mmDraw(+b.dataset.mmdraw || 1); return; }
    if (b.id === 'mm-back') { if (ex.mmFrom === 'holo') { ex.mmFrom = null; ex.view = 'planets'; go('holo'); return; } ex.view = 'sites'; ex.planet = 'station'; renderExplore(); return; }
    if (b.id === 'mmg-back') { if (ex.mmFrom === 'log') { go('log'); return; } if (ex.mmFrom === 'holo') { ex.mmFrom = null; ex.view = 'planets'; go('holo'); return; } ex.view = 'mmArena'; renderExplore(); return; }
    if (b.dataset.wkhub) { ex.view = 'wkhub'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.id === 'wkhub-back') { ex.view = 'sites'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.ewk) { ex.ewkT = b.dataset.ewk; ex.view = 'ewk'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.ewkd) { ex.ewkD = +b.dataset.ewkd; renderEwk(); return; }
    if (b.dataset.ewkgo) { startEwk(ex.ewkT, ex.ewkD | 0); return; }
    if (b.id === 'ewk-back') { ex.view = 'wkhub'; renderExplore(); return; }
    if (b.id === 'boss-back') {
      var BK2 = BOSSES[ex.boss];
      if (ex.view === 'weekly') ex.view = 'wkhub';
      else if (ex.bossFrom === 'hub') ex.view = 'bosshub';
      else if (BK2.fieldScene) { enterField(BK2.region, planetMapScenes(regionById(BK2.region)).findIndex(function (sc) { return sc.bgKey === BK2.fieldScene; })); return; }
      else if (ex.bossFrom === 'field' && BK2.region) { enterField(BK2.region); return; }
      else if (BK2.dept) { ex.view = 'area'; ex.area = BK2.dept; }
      else { ex.view = 'sites'; ex.planet = BK2.planet; ex.fpart = 'catch'; }
      renderExplore(); return;
    }
    if (b.id === 'home-back') { ex.view = 'area'; ex.area = '天门'; renderExplore(); return; }
    if (b.id === 'home-rn') { ex.homeEdit = true; renderHome(); var ip = $('home-name'); if (ip) { ip.focus(); ip.select(); } return; }
    if (b.id === 'home-ok') { saveHomeName(); return; }
    if (b.id === 'home-cancel') { ex.homeEdit = false; renderHome(); return; }
    if (b.dataset.hreap) { homeReap(+b.dataset.hreap, b); return; }
    if (b.dataset.hreapall) { homeReapAll(b); return; }
    if (b.dataset.hm) { toggleHomeMon(+b.dataset.hm); return; }
    if (b.dataset.teashop) { ex.view = 'teashop'; ex.area = '天门'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.tsbuy === 'cap') { teaShopBuy(); return; }
    if (b.id === 'ts-back') { ex.view = 'area'; ex.area = '天门'; renderExplore(); return; }
    if (b.dataset.hpoke) { estateHop(b.closest('.hm-fig')); return; }
    if (b.dataset.shop) { ex.view = 'shop'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.nursery || b.hasAttribute('data-gonursery')) { enterNursery(); return; }
    if (b.dataset.spa) { if (!spaOpen()) return; ex.view = 'spa'; ex.area = '咸宁'; ex.planet = 'jingchu'; ex.spaPick = null; spa(); renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.id === 'spa-back') { ex.view = 'area'; ex.area = '咸宁'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.spaslot != null && b.dataset.spaslot !== '') { ex.spaPick = ex.spaPick === +b.dataset.spaslot ? null : +b.dataset.spaslot; renderSpa(); return; }
    if (b.dataset.spain) { spaPut(ex.spaPick, +b.dataset.spain); return; }
    if (b.dataset.spaout != null && b.dataset.spaout !== '') { spaPut(+b.dataset.spaout, null); return; }
    if (b.dataset.spastart) { spaStart(); return; }
    if (b.dataset.spaend) { spaLeaveAsk(function () { renderSpa(); }); return; }
    if (b.dataset.sparoom) { openSpaRoom(); return; }
    if (b.dataset.medal) { if (!medalOpen()) return; ex.view = 'medal'; ex.area = '黄冈'; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.id === 'medal-back') { ex.view = 'area'; ex.area = '黄冈'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.promote) { promote(); return; }
    if (b.dataset.mdtype) { ex.mdType = b.dataset.mdtype; renderMedal(); return; }
    if (b.id === 'nursery-back') { ex.view = ex.nurseryBackArea ? 'area' : 'sites'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.incub) { nurseryPut(+b.dataset.incub.split('|')[0], b.dataset.incub.split('|')[1]); return; }
    if (b.hasAttribute('data-nursery-pick')) { nurseryChoose(+b.dataset.nurseryPick); return; }
    if (b.hasAttribute('data-nursery-staff')) { nurseryStaff(b); return; }
    if (b.dataset.hatch) { nurseryHatch(+b.dataset.hatch); return; }
    if (b.dataset.core) { openCore(); return; }
    if (b.dataset.forge) { enterForge(); return; }
    if (b.dataset.forgePanel) { forgePanel(b.dataset.forgePanel, b); return; }
    if (b.hasAttribute('data-forge-collect')) { forgeAction(b, 'collect'); return; }
    if (b.hasAttribute('data-forge-staff')) { forgeStaff(b); return; }
    if (b.id === 'forge-back') { ex.view = 'area'; ex.area = '黄石'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.farm) { if (!farmOpen()) return; ex.view = 'farm'; ex.area = '恩施'; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.fpi != null && b.dataset.fpi !== '') { farmPlotClick(+b.dataset.fpi); return; }
    if (b.hasAttribute('data-fplot-expand')) { farmExpand(b); return; }
    if (b.dataset.seedshopTab) {
      ex.seedShopTab = b.dataset.seedshopTab; seedShopRefresh();
      $('pg-explore').querySelector('[data-seedshop-tab="' + ex.seedShopTab + '"]').focus({ preventScroll:true }); return;
    }
    if (b.dataset.fpanel) {
      if (b.dataset.fpanel.indexOf('helper:') === 0) ex.fhelperSeed = null;
      farmPanel(b.dataset.fpanel); return;
    }
    if (b.dataset.fcare) {
      farmCareAction({ a:b.dataset.fcare, i:+b.dataset.fplot, t:b.dataset.fplanted ? +b.dataset.fplanted : undefined }, b); return;
    }
    if (b.hasAttribute('data-fhelper')) {
      var job = b.dataset.fhelperJob, u = b.dataset.fhelper ? +b.dataset.fhelper : null;
      var args = { a:'helper', u:u, job:job, from:b.dataset.fhelperFrom ? +b.dataset.fhelperFrom : null };
      if (job === 'sow' && u != null) {
        args.seed = document.querySelector('[data-fhelper-seed]').dataset.fhelperSeed;
      }
      farmCareAction(args, b); return;
    }
    if (b.dataset.fhelperSeed) {
      ex.fhelperSeed = b.dataset.fhelperSeed;
      var scroll = $('pg-explore').querySelector('.estate-choice-scroll');
      ex.fhelperScroll = scroll ? scroll.scrollTop : 0;
      farmPanel('helperSeed');
      $('pg-explore').querySelector('[data-fhelper-pick-seed][aria-pressed="true"]').focus({ preventScroll:true });
      return;
    }
    if (b.dataset.fhelperPickSeed) { ex.fhelperSeed = b.dataset.fhelperPickSeed; farmSeedBack(); return; }
    if (b.hasAttribute('data-fhelper-seed-back')) { farmSeedBack(); return; }
    if (b.dataset.fharvest) { farmBatch(); return; }
    if (b.dataset.fsow) { var fq = b.dataset.fsow.split('|'); farmPanel(null); farmPlant(+fq[0], fq[1]); return; }
    if (b.dataset.fsowall) { farmBatch(b.dataset.fsowall); return; }
    if (b.dataset.gofarm) { if (!farmOpen()) return; ex.bpanel = null; ex.fpanel = null; ex.baseEdit = null; ex.view = 'farm'; ex.area = '恩施'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.gohome) { if (!homeOpen()) return; ex.bpanel = null; ex.fpanel = null; ex.view = 'home'; ex.area = '天门'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.sow != null && b.dataset.sow !== '') { var si = +b.dataset.sow, sel = document.querySelector('[data-sowsel="' + si + '"]'); if (sel) farmPlant(si, sel.value); return; }
    if (b.dataset.seedshop) { if (!farmOpen()) return; ex.view = 'seedshop'; ex.area = '恩施'; ex.planet = 'jingchu'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.reap != null && b.dataset.reap !== '') { farmHarvest(+b.dataset.reap); return; }
    if (b.id === 'farm-back') { ex.view = 'area'; ex.area = '恩施'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.fpart) { if (ex.view === 'field') { PM.panel = b.dataset.fpart === 'catch' ? null : b.dataset.fpart; PM.helpers = false; renderField(); } else { ex.fpart = b.dataset.fpart; renderExplore(); } return; }
    if (b.dataset.flst) { ex.flSt = b.dataset.flst; PM.story = null; renderExplore(); var storyBody = $('pg-explore').querySelector('.planet-panel-story .planet-panel-body'); if (storyBody) storyBody.scrollTop = 0; return; }
    if (b.dataset.cgview) { openCgView(b.dataset.cgview); return; }
    if (b.dataset.field && !b.disabled) { enterField(b.dataset.field); return; }
    if (b.dataset.gather != null && b.dataset.gather !== '') { gatherAt(+b.dataset.gather); return; }
    if (b.dataset.jade != null) { jadeAt(+b.dataset.jade); return; }
    if (b.dataset.bowl) { putBowl(); return; }
    if (b.dataset.horn) { blowHorn(); return; }
    if (b.dataset.ore) { mineOre(b.dataset.ore); return; }
    if (b.dataset.travel) { engageTravel(+b.dataset.travel); return; }
    if (b.dataset.kbw) { engageOdo(+b.dataset.kbw); return; }
    if (b.dataset.sgk) { storyGather(b.dataset.sgsite, b.dataset.sgk, b); return; }
    if (b.dataset.iceblk) { iceBreak(b); return; }
    if (b.dataset.fmnpc) { fmNpcTalk(); return; }
    if (b.dataset.wfid) { engageField(+b.dataset.wfid); return; }
    if (b.dataset.wfnav) { fieldNav(+b.dataset.wfnav); return; }
    if (b.id === 'field-back') { var FR = regionById(ex.region); ex.view = 'sites'; if (FR) ex.planet = FR.planet; ex.fpart = 'catch'; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.dataset.goshop) { ex.planet = 'jingchu'; ex.area = '荆门'; ex.view = 'shop'; ex.tp = true; renderExplore(); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); return; }
    if (b.id === 'ex-area') { ex.view = 'area'; renderExplore(); return; }
    if (b.id === 'ex-ship') { ex.view = 'sites'; ex.planet = 'jingchu'; renderExplore(); return; }
    if (b.dataset.starMap && STAR_MAPS.some(function (map) { return map[0] === b.dataset.starMap; })) {
      var earth = b.dataset.starMap === 'earth';
      loadDestination(earth ? '正在载入地球地图～' : '正在载入马亚尔星系～', htmlImages(earth ? earthMap() : mayarMap()), function () {
        ex.starMap = b.dataset.starMap; ex.view = 'planets'; renderExplore();
        $('pg-explore').querySelector('[aria-pressed="true"][data-star-map]').focus({ preventScroll: true });
      });
      return;
    }
    if (b.dataset.earthPlace && Object.prototype.hasOwnProperty.call(EARTH_PLACES, b.dataset.earthPlace)) { openEarthPlace(b.dataset.earthPlace); return; }
    if (ex.view === 'earthPlace') {
      if (b.hasAttribute('data-mont-outfit')) { pickMontOutfit(b); return; }
      if (b.hasAttribute('data-earth-mini-open')) { setEarthMiniMap(true); return; }
      if (b.hasAttribute('data-earth-mini-close')) { setEarthMiniMap(false); return; }
      if (b.dataset.earthJump && ex.earthMiniMap) {
        var index = EARTH_PLACES[ex.earthPlace].scenes.findIndex(function (s) { return s[0] === b.dataset.earthJump; });
        if (index >= 0) openEarthPlace(ex.earthPlace, index);
        return;
      }
    }
    if (b.hasAttribute('data-earth-teacher') && ex.view === 'earthPlace') { earthTeacherTalk(b); return; }
    if (b.dataset.earthBack && ex.view === 'earthPlace') {
      ex.view = 'planets'; renderExplore();
      $('pg-explore').querySelector('[data-earth-place="' + ex.earthPlace + '"]').focus({ preventScroll: true }); return;
    }
    if (b.dataset.planet && !b.disabled) {
      var dest = planetOf(b.dataset.planet);
      if (dest.wild) planetMapEnter(dest.id, null, null, null, { after: function () { mysteryRoll(dest.name); } });
      else if (dest.sarena) goContest();
      else loadDestination('正在前往' + dest.name + '～', htmlImages(planetSitesHTML(dest)), function () {
        ex.planet = dest.id; ex.view = 'sites'; renderExplore(); mysteryRoll(dest.name);
      });
      return;
    }
    if (b.id === 'ex-back') { var P_ = ex.view === 'sites' && planetOf(ex.planet); if (P_ && P_.inStation) { ex.planet = 'station'; renderExplore(); return; } if (ex.view === 'bosshub' || (P_ && SHIP_SIDE[P_.id])) { ex.view = 'sites'; ex.planet = 'jingchu'; renderExplore(); return; } ex.view = 'planets'; renderExplore(); return; }
    if (b.dataset.go && unlocked(b.dataset.go)) { PM.panel = null; ex.arc = false; startVN(b.dataset.go, 'replay', $('pg-explore'), b.dataset.from === '0'); HSVIEW.to(0, HSVIEW.top($('pg-explore')) - 8); }
  });

  $('pg-explore').addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ex.view === 'farm' && ex.fpanel === 'helperSeed') { e.preventDefault(); e.stopPropagation(); farmSeedBack(); return; }
    if (e.key === 'Escape' && ex.view === 'earthPlace' && ex.earthMiniMap) { e.preventDefault(); e.stopPropagation(); setEarthMiniMap(false); return; }
    var g = e.target.closest && e.target.closest('.dept.open');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
  /* ----- 对话舞台 ----- */
  // 剧情开始时在后台静默预加载这一段要用到的 CG 和背景图，免得播到时才开始下载（2026-10-17）
  var PRELOAD = {};
  function preloadImg(src) { if (!src || PRELOAD[src]) return PRELOAD[src]; var im = new Image(); im.decoding = 'async'; im.src = src; PRELOAD[src] = im; return im; }
  function preloadVN(site) {
    var arr = SCRIPT[site] || [];
    arr.forEach(function (st) {
      if (st.cg && CG[st.cg]) { preloadImg(CG[st.cg][gender()] || CG[st.cg].m); if (CG[st.cg].land) preloadImg(CG[st.cg].land[gender()] || CG[st.cg].land.m); }   // 横版收尾图也一起预加载
      if (st.bg && BG[st.bg]) preloadImg(BG[st.bg]);
    });
  }
  // 这一段剧情要用到的全部图片（背景、CG、人物立绘和表情、出场的精灵和道具）：开始前先全部下载好（2026-10-27）
  function vnAssets(site) {
    var arr = SCRIPT[site] || [], out = [], on = [], rx = /src="([^"]+)"/g, m;
    var grab = function (html) { if (!html) return; rx.lastIndex = 0; while ((m = rx.exec(html))) out.push(m[1]); };
    if (SITES[site] && BG[SITES[site].bg]) out.push(BG[SITES[site].bg]);
    var siteBak = ex.site; ex.site = site;
    try {
      arr.forEach(function (st, i) {
        if (st.bg && BG[st.bg]) out.push(BG[st.bg]);
        if (st.card && CARDS[st.card]) { out.push(BG[CARDS[st.card].bg]); out.push(CARDS[st.card].img); }
        if (st.tableau === 'tracker') ['flora', 'kamble', 'pompeii', 'laiting', 'white'].forEach(function (id) { out.push(planetOf(id).img); });
        if (st.tableau === 'turkeyRush') out.push(form({ sid: 'turkey', lv: 1 }).img);
        if (st.cg && CG[st.cg]) { out.push(CG[st.cg][gender()] || CG[st.cg].m); if (CG[st.cg].land) out.push(CG[st.cg].land[gender()] || CG[st.cg].land.m); }
        if (st.on !== undefined) on = st.on || [];
        try { if (st.mons) grab(monsHTML(st.mons)); } catch (e1) {}
        on.forEach(function (o) { try { if (CAST[o[0]]) grab(standee(o[0], o[0] === 'p' ? pFace(arr, i) : st.f && st.f[o[0]])); } catch (e2) {} });
        if (st.s === 'b' && CAST.b) try { grab(standee('b', st.f && st.f.b)); } catch (e3) {}
      });
    } catch (e) {}
    ex.site = siteBak;
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  }
  var vnLoading = null;
  function startVN(site, mode, host, fromStart) {
    if (vnLoading === site) return;
    var list = vnAssets(site), left = list.filter(function (src) { var im = PRELOAD[src]; return !(im && im.complete); });
    if (!left.length) { startVN0(site, mode, host, fromStart); return; }
    vnLoading = site; if (mode === 'intro' && host) host.innerHTML = '';
    var L = LOADER.show('正在载入剧情「' + (SITES[site] ? SITES[site].name : '') + '」～', { delay: 150 }), n = 0, fin = false;
    var end = function () { if (fin) return; fin = true; clearTimeout(guard); L.done(function () { if (vnLoading !== site) return; vnLoading = null; startVN0(site, mode, host, fromStart); }); };
    var guard = setTimeout(end, 20000);   // 最多等 20 秒：网络很慢时不卡住
    left.forEach(function (src) {
      var im = preloadImg(src), one = function () { n++; L.set(n / left.length); if (n >= left.length) end(); };
      if (im.complete) one(); else { im.addEventListener('load', one, { once: true }); im.addEventListener('error', one, { once: true }); }
    });
  }
  function startVN0(site, mode, host, fromStart) {
    var pr; ex.site = site; pr = prog(site);
    if (mode !== 'intro') $('onboard').innerHTML = '';
    if (fromStart) { pr.at = 0; pr.ch = null; }
    ex.finPending = null;
    ex.mode = mode; ex.host = host; ex.view = mode === 'replay' ? 'vn' : ex.view;
    ex.i = stepAt(pr.at); ex.log = []; ex.auto = false; ex.skip = false; ex.pickSel = null; ex.curBg = null; ex.curCg = null;
    renderVN(); bgmScene();
  }
  function renderVN() {
    ex.curBg = null;   // 整个舞台会重建（例如剧情对战打完回来），背景图要重新设置，不然会是空白
    var S = SITES[ex.site], P = PLANETS.filter(function (p) { return p.id === S.planet; })[0], intro = ex.mode === 'intro';
    ex.host.innerHTML = (intro ? '<div class="vn-intro-head"><span class="sc-tag">' + S.chapter + '</span><span class="hint">点击画面、按空格或回车继续。读完地球上的三段剧情后进入游戏。</span></div>' : '') +
      '<div class="vn" id="vn" tabindex="0" aria-label="剧情对话，点击或按空格继续">' +
      '<img class="vn-bg" id="vn-bg" alt=""><img class="vn-bg vn-bg2" id="vn-bg2" alt="">' +
      '<div class="vn-chars" id="vn-chars"></div>' +
      '<div class="vn-mons" id="vn-mons"></div>' +
      '<div class="vn-cgwrap" id="vn-cg"><div class="vn-cg-bg" id="vn-cg-bg" aria-hidden="true"></div><div class="vn-cg-pic" id="vn-cg-pic"></div></div>' +
      '<div class="vn-fx" id="vn-fx" aria-hidden="true"></div>' +
      '<div class="vn-top"><span class="vn-loc">' + P.name + ' · ' + S.name + '<small id="vn-spot"></small></span><span class="vn-ch">' + S.chapter + '</span>' +
      '<span class="vn-btns"><button type="button" data-vn="hide" title="隐藏界面，欣赏背景和立绘（H 键）">隐藏</button><button type="button" data-vn="log">记录</button><button type="button" data-vn="auto" id="vn-auto">自动</button><button type="button" data-vn="skip" id="vn-skip">跳过</button>' + (intro ? '' : '<button type="button" data-vn="exit">退出</button>') + '</span></div>' +
      '<div class="vn-box" id="vn-box"><div class="vn-name" id="vn-name"></div><p class="vn-text" id="vn-text"></p><span class="vn-next" id="vn-next" aria-hidden="true">▼</span></div>' +
      '<div class="vn-choices" id="vn-choices" hidden></div>' +
      '<div class="vn-pick" id="vn-pick" hidden></div>' +
      '<div class="vn-log" id="vn-log" hidden></div>' +
      '<div class="vn-end" id="vn-end" hidden></div><div class="vn-restore" aria-hidden="true">点击任意处恢复界面</div></div>';
    var cgPic = $('vn-cg-pic'), cgWrap = $('vn-cg');
    cgPic.addEventListener('animationend', function (e) {
      if (e.animationName === 'vncgScroll') { cgWrap.classList.remove('play'); cgWrap.classList.add('shake'); }
      else if (e.animationName === 'vncgShake') { cgWrap.classList.remove('shake'); cgWrap.classList.add('full'); cgFit(); }   // 定格：按屏幕比例挑竖版 / 横版，铺满或居中
    });
    show();
    try { if ($('vn-end').hidden) $('vn').focus({ preventScroll: true }); } catch (er) {}
  }
  function stopTimers() { clearTimeout(ex.timer); clearInterval(ex.tick); ex.timer = null; ex.tick = null; clearInterval(ex.farmTick); stopField(); }
  function setBg(k) {
    if (ex.curBg === k) return;
    var a = $('vn-bg'), b = $('vn-bg2');
    if (!ex.curBg) { a.src = BG[k]; } else { b.src = BG[k]; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in'); setTimeout(function () { if (a.isConnected) { a.src = BG[k]; b.classList.remove('in'); } }, 520); }
    a.style.objectPosition = b.style.objectPosition = BG_POS[k] || '';
    ex.curBg = k; $('vn-spot').textContent = ' · ' + ((ex.site && SITES[ex.site] && SITES[ex.site].spot) || BG_NAME[k] || '');   // spot：画面借用别处背景时，地点名按剧情写
  }
  // 剧情画面特效（剧本行写 fx）：boom 爆炸白光（炸弹）、light 温暖的光芒爆裂（叶子喵登场）、purple 深紫色瘴气涌出、quake 画面震动
  function vnFx(k) {
    var f = $('vn-fx'), v = $('vn'); if (!f || !v) return;
    if (ex.skip) return;
    f.className = 'vn-fx'; v.classList.remove('quake'); void f.offsetWidth;
    if (k === 'quake') { v.classList.add('quake'); return; }
    f.classList.add(k); if (k === 'boom' || k === 'purple') v.classList.add('quake');
  }
  // 剧情 CG：整屏竖图，出现时先从上往下「扫」过一遍，接一下screen shake，再定格展示完整画面；按主角性别选图
  /* CG 定格时适配屏幕：竖版（约 0.7）和横版（约 3:1）里挑和画面比例更接近的一张；
   * 比例差得不多就铺满（裁掉一点边），差得多就完整居中，空出来的地方用同一张图放大、模糊垫底，不留黑边 */
  var CG_AR = {};
  function cgFit() {
    var w = $('vn-cg'), pic = $('vn-cg-pic'), bg = $('vn-cg-bg'), k = ex.curCg; if (!w || !pic || !k || !CG[k] || !w.classList.contains('full')) return;
    var box = w.getBoundingClientRect(), ar = box.width / Math.max(1, box.height);
    var cands = [{ src: CG[k][gender()] || CG[k].m, land: false }]; if (CG[k].land) cands.push({ src: CG[k].land[gender()] || CG[k].land.m, land: true });
    cands.forEach(function (c) { if (!CG_AR[c.src]) { var im = preloadImg(c.src); if (im && im.naturalWidth) CG_AR[c.src] = im.naturalWidth / im.naturalHeight; else if (im) im.addEventListener('load', function () { CG_AR[c.src] = im.naturalWidth / im.naturalHeight; cgFit(); }, { once: true }); } c.ar = CG_AR[c.src] || (c.land ? 3 : 0.7); c.miss = Math.abs(Math.log(ar / c.ar)); });
    cands.sort(function (a, b) { return a.miss - b.miss; });
    var c = cands[0], url = 'url(' + c.src + ')';
    pic.style.backgroundImage = url; if (bg) bg.style.backgroundImage = url;
    w.classList.toggle('land', c.land);
    w.classList.toggle('fill', c.miss < Math.log(1.3));   // 比例差不到 1.3 倍：直接铺满
  }
  window.addEventListener('resize', function () { cgFit(); });
  function setCG(k) {
    var w = $('vn-cg'); if (!w) return;
    if (!k) { if (ex.curCg) { w.classList.remove('show', 'play', 'shake', 'full', 'land', 'fill'); ex.curCg = null; } return; }
    if (ex.curCg === k) return;
    ex.curCg = k;
    if (!acc.cgSeen) acc.cgSeen = {}; if (!acc.cgSeen[k]) { acc.cgSeen[k] = Date.now(); save(); }   // CG 画廊：记下看过的
    var src = CG[k] ? (CG[k][gender()] || CG[k].m) : '';
    $('vn-cg-pic').style.backgroundImage = src ? 'url(' + src + ')' : 'none';
    w.classList.remove('play', 'shake', 'full', 'land', 'fill'); if ($('vn-cg-bg')) $('vn-cg-bg').style.backgroundImage = 'none';
    void w.offsetWidth;
    w.classList.add('show');
    var go_ = function () { if (ex.curCg !== k) return; void w.offsetWidth; w.classList.add('play'); };
    var im = src && preloadImg(src);
    if (im && !im.complete) { var t0 = setTimeout(go_, 4000); im.addEventListener('load', function () { clearTimeout(t0); go_(); }, { once: true }); }   // 还没下载完：等图到了再开始运镜（最多等 4 秒）
    else go_();
  }
  function monsHTML(mode) {
    var img = function (sid, cls, label) { return '<figure class="vn-mon ' + cls + '"><img src="' + form({ sid: sid, lv: START_LV }).img + '" alt=""><figcaption>' + esc(label) + '</figcaption></figure>'; };
    if (mode === 'cooling') { var cool = (acc.teams[acc.active] || []).map(mon).filter(Boolean).filter(function (m) { return SPMAP[m.sid].types.some(function (t) { return t === '水' || t === '冰'; }); })[0]; return cool ? '<figure class="vn-mon tw plain"><img src="' + form(cool).img + '" alt=""><figcaption>' + esc(form(cool).name) + '</figcaption></figure>' : ''; }
    if (mode === 'all') return STARTERS.map(function (sid, i) { return img(sid, ['a1', 'a2', 'a3'][i], monName(sid)); }).join('');
    if (mode && mode.indexOf('tw:') === 0) { var tsid = mode.slice(3); return '<figure class="vn-mon tw"><img src="' + form({ sid: tsid, lv: 3 }).img + '" alt=""><figcaption>被污染的' + esc(form({ sid: tsid, lv: 3 }).name) + '</figcaption></figure>'; }
    if (mode && mode.indexOf('item:') === 0) { var ip = mode.split(':'); return ITEM_IMG[ip[1]] ? '<figure class="vn-mon tw plain item"><img src="' + ITEM_IMG[ip[1]] + '" alt=""><figcaption>' + esc(ip[2] || '') + '</figcaption></figure>' : ''; }   // item:道具图:标签（剧情里出现的道具）
    if (mode && mode.indexOf('mon:') === 0) { var mp = mode.split(':'); return '<figure class="vn-mon tw plain"><img src="' + form({ sid: mp[1], lv: +mp[2] || 1 }).img + '" alt=""><figcaption>' + esc(mp[3] || form({ sid: mp[1], lv: +mp[2] || 1 }).name) + '</figcaption></figure>'; }   // mon:精灵:等级:标签
    if (mode && mode.indexOf('mia:') === 0) { var xp = mode.split(':'), xl = +xp[2] || 1, xf = form({ sid: xp[1], lv: xl }), fx = typeof FORM_FX_SPRITES !== 'undefined' && FORM_FX_SPRITES[xp[1]]; return '<figure class="vn-mon tw plain mia"><img src="' + (fx && fx.miasma && xl >= 50 ? fx.miasma : xf.img) + '" alt=""><figcaption>' + esc(xp[3] || '瘴气' + xf.name) + '</figcaption></figure>'; }   // mia:精灵:等级:标签（瘴气变异的样子，带紫色光晕）
    if (mode && mode.indexOf('team:') === 0) {   // 配队里某种属性的精灵（第十一段：水系精灵一起喷水）
      var tt = mode.slice(5), L = (acc.teams[acc.active] || []).map(mon).filter(function (m) { return m && SPMAP[m.sid] && SPMAP[m.sid].types.indexOf(tt) >= 0; }).slice(0, 4);
      return '<div class="vn-team">' + L.map(function (m) { return '<figure class="vn-mon tw plain spray"><img src="' + form(m).img + '" alt=""><figcaption>' + esc(form(m).name) + '</figcaption></figure>'; }).join('') + '</div>';
    }
    if (mode === 'mine' && acc.starter) return img(acc.starter, 'me', starterName());
    if (mode === 'pair' && acc.starter) return img(acc.starter, 'me', starterName()) + (acc.rival ? img(acc.rival, 'rv', monName(acc.rival)) : '');
    return '';
  }
  function show() {
    stopTimers();
    var arr = SCRIPT[ex.site], pr = prog(ex.site);
    ex.i = stepAt(ex.i);
    if ($('vn-card') && !(arr[ex.i] && arr[ex.i].card)) { $('vn-card').remove(); $('vn-box').hidden = false; }
    if (ex.i >= arr.length) { finish(); return; }
    pr.at = ex.i; save();
    var st = arr[ex.i], on = carry(ex.i, 'on', []), mons = carry(ex.i, 'mons', '');
    $('vn').classList.toggle('memory', !!carry(ex.i, 'memory', false));
    setBg(carry(ex.i, 'bg', SITES[ex.site].bg));
    setCG(carry(ex.i, 'cg', null));
    if (st.bgm !== undefined) setTimeout(bgmScene, 0);   // 剧本切歌：立刻换，不等 0.5 秒的轮询
    if (st.fx) vnFx(st.fx);
    seeStep(st, st.mons !== undefined ? st.mons : mons);
    if (st.give) storyGive(ex.site, st.give);
    var monsH = monsHTML(mons); if ($('vn-mons').dataset.k !== mons + acc.starter) { $('vn-mons').innerHTML = monsH; $('vn-mons').dataset.k = mons + acc.starter; }
    var tableau = $('vn-tableau'); if (tableau) tableau.remove();
    if (st.tableau) { $('vn').insertAdjacentHTML('beforeend', vnTableauHTML(st.tableau)); ex.tableauAt = Date.now(); }
    $('vn-chars').innerHTML = on.map(function (o) {
      var k = o[0], pos = o[1], speak = st.s === k;
      return '<div class="vn-fig ' + pos + (CAST[k].img || CAST[k].spr ? ' art' : '') + (CAST[k].full ? ' full' : '') + (speak ? ' speak' : st.s && st.s !== 'n' && !st.choice ? ' dim' : '') + '" style="--cc:' + CAST[k].color + '">' + standee(k, k === 'p' ? pFace(arr, ex.i) : st.f && st.f[k]) + '<span class="vn-tag">' + esc(CAST[k].name()) + '</span></div>';
    }).join('');
    // Bttp 不在现场、通过无线电说话时：在画面右上方显示他的全息投影（荆楚号上的剧情是当面说话，不显示）
    if ((st.s === 'b' && SITES[ex.site].planet !== 'jingchu' || st.remote && st.s === 't') && !on.some(function (o) { return o[0] === st.s; })) {
      var hk = 'holo:' + ex.site + ':' + st.s, hold = $('vn-chars').dataset.holo === hk, hc = CAST[st.s];
      $('vn-chars').insertAdjacentHTML('beforeend', '<div class="vn-fig holo art' + (hold ? ' still' : '') + '" style="--cc:' + hc.color + '">' + standee(st.s, st.f && st.f[st.s]) + '<span class="vn-tag">' + esc(hc.name()) + ' · 全息通讯</span><i class="holo-base" aria-hidden="true"></i></div>');
      $('vn-chars').dataset.holo = hk;
    } else $('vn-chars').dataset.holo = '';
    $('vn-choices').hidden = true; $('vn-pick').hidden = true; $('vn-box').classList.remove('wait');
    if (st.card && showCard(st.card)) { $('vn-box').hidden = true; ex.skip = false; ex.auto = false; ex.typing = false; ex.full = ''; syncBtns(); return; }
    if (st.choice) {
      $('vn-box').classList.add('wait'); $('vn-choices').hidden = false;
      $('vn-choices').innerHTML = st.choice.map(function (c) { return '<button type="button" class="vn-opt" data-ch="' + c.k + '">' + esc(fill(c.t)) + '</button>'; }).join('');
      ex.skip = false; syncBtns(); return;
    }
    if (st.pick || st.battle || (st.pay && !paidOk(st.pay)) || (st.needAnyType && !typeCheckOk(st))) { ex.skip = false; ex.auto = false; syncBtns(); }
    var nar = st.s === 'n', name = nar ? '' : CAST[st.s].name();
    $('vn-name').textContent = name; $('vn-name').hidden = nar; $('vn-name').style.setProperty('--cc', nar ? '' : CAST[st.s].color);
    $('vn-box').classList.toggle('narr', nar);
    ex.full = fill(st.t); ex.shown = 0; ex.typing = true; $('vn-next').hidden = true;
    ex.log.push({ n: name, t: ex.full });
    var chars = Array.from(ex.full), txt = $('vn-text');
    if (ex.skip) { txt.textContent = ex.full; ex.typing = false; ex.timer = setTimeout(next, 70); return; }
    txt.textContent = '';
    ex.tick = setInterval(function () { ex.shown++; txt.textContent = chars.slice(0, ex.shown).join(''); if (ex.shown >= chars.length) doneTyping(); }, 32);
  }
  function doneTyping() {
    clearInterval(ex.tick); ex.tick = null; ex.typing = false;
    $('vn-text').textContent = ex.full;
    var st = SCRIPT[ex.site][ex.i];
    if (st && st.pick) { openPick(); return; }
    if (st && st.battle) { openFight(st.battle); return; }
    if (st && st.needType && !teamHasType(st.needType)) { openNeedType(st.needType); return; }
    if (st && st.needAnyType && !typeCheckOk(st)) { openNeedAnyType(st); return; }
    if (st && st.pay && !paidOk(st.pay)) { openPay(st.pay); return; }
    $('vn-next').hidden = false;
    if (ex.auto) ex.timer = setTimeout(next, 1200 + Array.from(ex.full).length * 45);
  }
  // 全屏标题演出（2026-10-31，剧本行写 card）：背景 + 标题图，标题图上扫过一道光；点击继续
  var CARDS = { flora: { bg: 'fl_salt', img: 'images/cg/fl_title.webp', label: 'NO.1 盐碱瘴气星球 · 芙罗拉（Flora） · 深度的腐朽' }, pompeii: { bg: 'pp_lake', img: 'images/cg/pp_title.webp', label: 'NO.3 熔山焚尽恶巢 · 庞贝 Pompeius · 火焰醒觉之刻' }, kb: { bg: 'kb_isle', img: 'images/cg/kb_title.webp' }, nebula: { bg: 'black', img: 'images/cg/nebula_reveal.webp' }, kbclear: { bg: 'black', img: 'images/cg/kb_clear.webp' } };   // kbclear：第二章通关「雾海突破」   // nebula：星云显现（第二章后面用）
  function showCard(k) {
    var C = CARDS[k], v = $('vn'); if (!C || !v) return false;
    if ($('vn-card')) $('vn-card').remove();
    var el = document.createElement('div'); el.className = 'vn-card'; el.id = 'vn-card';
    el.innerHTML = '<img class="vc-bg" src="' + BG[C.bg] + '" alt=""><img class="vc-art" src="' + C.img + '" alt="' + esc(C.label || '') + '"><i class="vc-shine" aria-hidden="true" style="-webkit-mask-image:url(' + C.img + ');mask-image:url(' + C.img + ')"></i><span class="vc-tip">点击继续</span>';
    v.appendChild(el); ex.cardAt = Date.now();
    return true;
  }
  function vnTableauHTML(kind) {
    if (kind === 'tracker') return '<section id="vn-tableau" class="vn-tracker" aria-label="马亚尔星系全息图"><header><small>荆楚号 · 信号追踪</small><b>马亚尔星系</b><span>辰爷的定位装置 · 已连接</span></header><div class="vt-orbits">' + ['flora', 'kamble', 'pompeii', 'laiting', 'white'].map(function (id, i) { var p = planetOf(id); return '<figure class="vt-planet' + (id === 'pompeii' ? ' target' : '') + '" style="--i:' + i + '"><img src="' + p.img + '" alt=""><figcaption>' + esc(p.name) + '</figcaption>' + (id === 'pompeii' ? '<span class="vt-pin">辰爷 · 信号定位</span>' : '') + '</figure>'; }).join('') + '</div><footer>目的地：庞贝星　/　地表持续高温</footer></section>';
    if (kind === 'turkeyRush') return '<section id="vn-tableau" class="vn-turkey-rush" aria-label="一群米饭火鸡冲向饮火城墙"><div class="vtr-ground"></div><div class="vtr-wall"><i></i><b>饮火城</b></div>' + Array.from({ length: 12 }, function (_, i) { return '<img class="vtr-turkey" src="' + form({ sid: 'turkey', lv: 1 }).img + '" alt="米饭火鸡" style="--lane:' + (i % 3) + ';--delay:' + (i * .13) + 's;--size:' + (1 - (i % 3) * .12) + '">'; }).join('') + '<div class="vtr-dust" aria-hidden="true">✦　✧　✦</div><span class="vtr-caption">火鸡冲锋！</span></section>';
    return '';
  }
  // 剧本里要交东西（pay：{ id, items }）：交过才能往下读（交易 story · pay，服务器扣道具）
  function paidOk(P) { var pr = prog(ex.site); return !!(pr.paid && pr.paid[P.id]); }
  function openPay(P) {
    var el = $('vn-pick'), ok = Object.keys(P.items).every(function (k) { return (acc.items[k] || 0) >= P.items[k]; });
    el.hidden = false; $('vn-box').classList.add('wait');
    el.innerHTML = '<div class="vn-fight vn-pay' + (P.source === 'flora' ? ' vn-pay-rice' : '') + '"><b>' + esc(P.title || '交出道具') + '</b><div class="vp-items">' + Object.keys(P.items).map(function (k) {
      var have = acc.items[k] || 0;
      return '<span class="vp-it' + (have >= P.items[k] ? '' : ' short') + '"><span class="vp-ic">' + H.itemIcon(k) + '</span><b>' + esc(itemName(k)) + ' ×' + P.items[k] + '</b><small>持有 ' + fmt(have) + '</small></span>';
    }).join('') + '</div>' +
      (ok ? '' : '<p class="hint">数量不够。' + esc(P.hint || '药草可以在荆楚号 · 恩施 · 生态舱的「太空种植园」种出来。可以先点右上角「退出」，准备好以后回来，会从这里接着读。') + '</p>') +
      '<div class="row">' + (!ok && P.source === 'flora' ? '<button type="button" class="btn" data-vn="riceSource">前往芙罗拉星找稻种 →</button>' : '') + '<button type="button" class="btn primary" data-vn="pay"' + (ok ? '' : ' disabled') + '>' + esc(P.button || '交出') + '</button></div></div>';
  }
  function typeCheckOk(st) { var pr = prog(ex.site); return !!(pr.checked && pr.checked[st.check]); }
  function openNeedAnyType(st) {
    var have = st.needAnyType.some(teamHasType), el = $('vn-pick'); el.hidden = false; $('vn-box').classList.add('wait');
    el.innerHTML = '<div class="vn-fight vn-cooling"><b>先给大家降降温</b><p>当前出战背包里需要一只水系或冰系精灵。</p><p class="hint">' + (have ? '伙伴已经准备好了，可以帮大家降温。' : '去精灵一览调整配队，回来会从这里继续。') + '</p><div class="row"><button type="button" class="btn" data-vn="coolingTeam">调整出战背包</button><button type="button" class="btn primary" data-vn="checkType"' + (have ? '' : ' disabled') + '>让精灵帮忙降温</button></div></div>';
  }
  // 剧本里要求配队里有某种属性的精灵（needType）：没有就停在这里，调整配队后点「重新检查」继续
  function teamHasType(t) { if (Array.isArray(t)) return t.every(teamHasType); return (acc.teams[acc.active] || []).map(mon).filter(Boolean).some(function (m) { return SPMAP[m.sid] && SPMAP[m.sid].types.indexOf(t) >= 0; }); }   // t 可以是数组：每种属性都要有
  function openNeedType(t) {
    if (Array.isArray(t)) { var miss = t.filter(function (x) { return !teamHasType(x); }); t = miss.join('系、'); }
    var el = $('vn-pick'); el.hidden = false; $('vn-box').classList.add('wait');
    el.innerHTML = '<div class="vn-fight"><b>需要一只' + t + '系精灵</b><p>在当前出战配队（' + tName(acc.active) + '）里放一只' + t + '系精灵，再继续剧情。</p><p class="hint">可以先点右上角「退出」，到「精灵背包」调整配队，回来时会从这里接着读。</p><button type="button" class="btn primary" data-vn="needok">重新检查</button></div>';
  }
  function openFight(key) {
    var F = FIGHTS[key], el = $('vn-pick'), fteam = fightTeam(F), f0 = fteam[0];
    var mineImg = F.pteam ? (F.pteam[0].img || formImg(SPMAP[F.pteam[0].sid], F.pteam[0].st != null ? F.pteam[0].st : stageOf(SPMAP[F.pteam[0].sid], F.pteam[0].lv))) : (((acc.teams[acc.active] || []).map(mon).filter(Boolean)[0] || acc.mons[0]) ? form((acc.teams[acc.active] || []).map(mon).filter(Boolean)[0] || acc.mons[0]).img : '');
    var foeImg = f0.img || (f0.moves || f0.boss ? (f0.sid === 'dummy' ? '' : formImg(SPMAP[f0.sid], stageOf(SPMAP[f0.sid], f0.lv))) : form({ sid: f0.sid, lv: f0.lv }).img);
    var foeName = f0.nick || form({ sid: f0.sid, lv: f0.lv }).name;
    el.hidden = false;
    el.innerHTML = '<div class="vn-fight"><b>剧情对战</b><div class="vf-row"><img src="' + mineImg + '" alt=""><span class="vs">VS</span><img src="' + foeImg + '" alt=""></div>' +
      '<p>' + (F.pteam ? esc(F.pteam[0].nick || SPMAP[F.pteam[0].sid].name) + '（LV' + F.pteam[0].lv + '）' : '你的出战配队（' + tName(acc.active) + '）') + '对阵 ' + (F.desc ? esc(F.desc) : esc(F.foe) + ' 的 ' + esc(foeName) + '（LV' + f0.lv + '）') + '</p>' +
      (F.allyMon && F.allyOpt ? '<label class="vf-ally"><input type="checkbox" data-vnally="1"' + (ex.allyOff ? '' : ' checked') + '> 带上' + esc(F.allyMon.nick || SPMAP[F.allyMon.sid].name) + '（LV' + F.allyMon.lv + '）助战' + (F.allyMon.boss && F.allyMon.boss.purify ? '　<span class="hint">剧情限定特性「净化光芒」：对瘴气精灵伤害 +100%</span>' : '') + '</label>' : '') +
      '<button type="button" class="btn primary" data-vn="fight" data-fk="' + key + '">开始对战</button></div>';
  }
  function openPick() {
    var el = $('vn-pick'), sel = ex.pickSel;
    el.hidden = false;
    el.innerHTML = '<div class="vp-cards" role="radiogroup" aria-label="选择初始精灵">' + STARTERS.map(function (sid) {
      var s = SPMAP[sid], f = form({ sid: sid, lv: START_LV });
      return '<button type="button" class="vp-card' + (sel === sid ? ' sel' : '') + '" role="radio" aria-checked="' + (sel === sid) + '" data-pk="' + sid + '">' +
        '<img src="' + f.img + '" alt=""><span class="nm">' + esc(f.name) + '</span><span class="tc">' + tchips(s.types) + '<span class="chip">LV' + START_LV + '</span></span>' +
        (f.d ? '<span class="fd">' + esc(f.d) + '</span>' : '') + '<span class="ab">特性 · ' + esc(s.ability.n) + '</span><span class="ad">' + esc(s.ability.d) + '</span>' +
        (s.placeholder ? '<span class="placeholder-note">数值和技能还是占位</span>' : '') + '</button>';
    }).join('') + '</div><div class="vp-foot"><span>' + (sel ? '选择 <b>' + esc(monName(sel)) + '</b> 作为你的伙伴？选定后不能更换。' : '点击一只精灵') + '</span>' +
      '<button type="button" class="btn primary" data-vn="pickok"' + (sel ? '' : ' disabled') + '>就选它了</button></div>';
  }
  function next() {
    if (!$('vn')) return;
    if (ex.typing) { doneTyping(); return; }
    var st = SCRIPT[ex.site][ex.i]; if (st && (st.choice || st.pick || st.battle || (st.pay && !paidOk(st.pay)) || (st.needAnyType && !typeCheckOk(st)))) return;
    if (st && st.card && $('vn-card') && Date.now() - (ex.cardAt || 0) < 2600) return;   // 标题演出至少放完入场动画
    if (st && st.tableau === 'turkeyRush' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && Date.now() - ex.tableauAt < 3600) { if (ex.skip || ex.auto) ex.timer = setTimeout(next, 3600 - (Date.now() - ex.tableauAt)); return; }
    ex.i++; show();
  }
  // 第一次读完第十段后弹出：芙罗拉星已经被腐化
  // 坎伯兰星变色（2026-10-31）：第十七段读完 → 稍微变红（保卫战开始）；第十八段读完 → 最红
  function kbShiftNotice(to) {
    if ($('fallen-dlg')) return;
    var from = to === 4 ? 2 : to === 0 ? 4 : 0, war = to === 2, calm = to === 0;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'fallen-dlg';
    d.innerHTML = '<div class="soc-box fallen-box" role="dialog" aria-modal="true" aria-label="坎伯兰星"><span class="step">坎伯兰星</span><h2>' + (war ? '异变' : calm ? '平静' : '星云显现') + '</h2>' +
      '<div class="fallen-planet" aria-hidden="true"><img class="fp-a" src="images/planets/kamble_' + from + '.webp?v=2" alt=""><img class="fp-b" src="images/planets/kamble_' + to + '.webp?v=2" alt=""><i class="fp-fog kb"></i></div>' +
      (war ? '<p>坎伯兰星的颜色发生了变化，海面隐隐泛着红光。</p><p>沉睡在海底的机械精灵，正在一个接一个地苏醒。</p>' +
        '<div class="pw-open"><span class="chip log-tag pw-tag">全服任务</span><b>坎伯兰星保卫战已开启</b><span>坎伯兰星的三个野外区域会出现奥多亚克，所有船员一起击退它们。在航行日志和坎伯兰星的「星球任务」里查看。</span></div>'
        : calm ? '<p>玫瑰星云沉入了海底。</p><p>坎伯兰星，恢复了原本的蓝色。</p>' : '<p>坎伯兰星被染成了血一样的红色。</p><p class="hint">第十九段「玫瑰之战」已经开放。</p>') +
      '<div class="soc-foot">' + (war ? '<button type="button" class="btn" data-fallenlog="1">去看看</button>' : '') + '<button type="button" class="btn primary" data-fallenx="1">知道了</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target.closest('[data-fallenlog]')) { d.remove(); go('log'); } });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-fallenx]')) d.remove(); });
  }
  function floraFallenNotice() {
    if ($('fallen-dlg')) return;
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'fallen-dlg';
    d.innerHTML = '<div class="soc-box fallen-box" role="dialog" aria-modal="true" aria-label="芙罗拉星"><span class="step">芙罗拉星</span><h2>腐化</h2>' +
      '<div class="fallen-planet" aria-hidden="true"><img class="fp-a" src="images/planets/flora.webp?v=3" alt=""><img class="fp-b" src="images/planets/flora_corrupt.webp?v=3" alt=""><i class="fp-fog"></i></div>' +
      '<p>现在，芙罗拉星和星球上的绝大多数精灵，已经被瘴气腐化了。</p>' +
      '<p>尽力驱散这些诅咒吧……如果有用的话。</p>' +
      '<p class="hint">芙罗拉星的野外遇到的精灵都变成了腐化精灵，无法捕捉。击败它们，同样计入星球任务「祛除瘴气」。</p>' +
      '<div class="pw-open"><span class="chip log-tag pw-tag">全服任务</span><b>瘴气驱逐战已开启</b><span>所有船员一起击败腐化精灵，推进全服进度条，达到里程碑就能领取奖励。在航行日志和芙罗拉星的「星球任务」里查看。</span></div>' +
      '<div class="soc-foot"><button type="button" class="btn" data-fallenlog="1">去看看</button><button type="button" class="btn primary" data-fallenx="1">知道了</button></div></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target.closest('[data-fallenlog]')) { d.remove(); go('log'); } });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-fallenx]')) d.remove(); });
  }
  // 读完一段：进度、奖励、章节大奖由服务器结算（交易 story，js/engine/story.js）
  function finish(tries, site0) {
    stopTimers();
    var site = site0 || ex.site; if (ex.site !== site) return;
    if (!site0 && $('vn-end') && !$('vn-end').hidden) return;   // 结束画面已经在了（点背景不再重画，免得奖励那一栏消失）
    var pr = prog(site);
    if (pr.done) { if (!site0 && ex.finPending === site) return; pr.at = 0; save(); finishShow(null, null, false); return; }
    if (!site0 && ex.finPending === site) return;   // 已经在结算这一段了（连点）
    ex.finPending = site;
    txRun('story', { a: 'done', site: site }, function (r) {
      ex.finPending = null;
      if (ex.site !== site) return;
      var R = r.reward || null, chPaid = r.chapters && r.chapters.length ? CHAPTERS.filter(function (C) { return C.id === r.chapters[r.chapters.length - 1]; })[0] : null;
      if (R && R.gift && R.gift.length) setTimeout(function () { txRun('gift', { k: 'story', id: site }, function () { renderTop(); }); }, 0);   // 送的精灵走交易（grow.js）
      finishShow(R, chPaid, !r.again);
    }, function (err) {
      if (err === '' && (tries || 0) < 20) { setTimeout(function () { finish((tries || 0) + 1, site); }, 300); return; }   // 上一笔交易还没结束
      ex.finPending = null;
      if (ex.site !== site) return;
      toast('这段剧情的进度没能保存：' + (err || '请稍后再试') + '。');
      finishShow(null, null, false, err || '进度没能保存');
    });
  }
  function finishShow(R, chPaid, firstDone, failMsg) {
    var intro = ex.mode === 'intro';
    if (ex.site === 'helenaArrival' && prog('helenaArrival').done && !failMsg) { stopTimers(); ex.mode = null; ex.view = 'sites'; go('christmas'); return; }
    if (!$('vn-end')) { if (R || chPaid) renderRes(); return; }   // 已经离开剧情画面了
    if (ex.site === 'flora6' && firstDone) setTimeout(floraFallenNotice, 600);
    if ((ex.site === 'kb6' || ex.site === 'kb7' || ex.site === 'kb8') && firstDone) { fields = {}; var kbTo = ex.site === 'kb8' ? 0 : ex.site === 'kb7' ? 4 : 2; setTimeout(function () { kbShiftNotice(kbTo); }, 600); }
    if (ex.site === 'flora7' && firstDone && mmLive()) setTimeout(mmEventPop, 900);   // 恢复后的场景由 fieldState 同步刷新。
    var offerDiveHelmet = firstDone && R && R.wardrobe === WARDROBE.DIVE_HELMET.id;
    if (R || chPaid) igSeen();
    if (chPaid) renderRes();
    if (R && ready()) renderRes();
    var nxt = Object.keys(SITES).filter(function (id) { return SITES[id].after === ex.site && !SITES[id].side; })[0] || Object.keys(SITES).filter(function (id) { return SITES[id].after === ex.site && unlocked(id); })[0];
    if (R && R.title) { checkTitles(); renderTitle(); }
    var nxtP = nxt && PLANETS.filter(function (p) { return p.id === SITES[nxt].planet; })[0];
    if (UNLOCK[ex.site]) syncBattle();
    ex.auto = false; ex.skip = false;
    $('vn-chars').innerHTML = ''; $('vn-mons').innerHTML = ''; $('vn-box').hidden = true; $('vn-choices').hidden = true;
    $('vn-end').hidden = false;
    $('vn-end').innerHTML = '<div class="vn-endbox" role="dialog" aria-modal="true" aria-labelledby="vn-end-heading"><header class="vn-endhead"><span class="sc-tag">' + esc(SITES[ex.site].chapter) + '</span><h2 class="vn-end-title" id="vn-end-heading">完</h2></header><div class="vn-endbody" tabindex="0" role="region" aria-label="任务完成与奖励说明">' + (failMsg ? '<p><b class="red">' + esc(failMsg) + '</b></p>' : '') +
      (R ? '<p>获得奖励</p><div class="vn-reward">' + rwList(R).map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div>' : '') +
      (offerDiveHelmet ? '<p>下水前，记得在「储存 → 玩家装扮 → 头部」戴好潜水头盔。</p><button type="button" class="btn" data-vn="wearDiveHelmet">前往穿戴</button>' : '') +
      (ex.site === 'rare' && !nxt ? '<p><b class="red">任务：捕捉一种稀有精灵，然后回学院部汇报。</b></p>' : '') + (R && R.title ? '<p class="hint">点击右上角的名字即可佩戴称号。</p>' : '') +
      (chPaid ? '<div class="vn-chap"><b>「' + chPaid.n + '」完成！</b><p>章节大奖</p><div class="vn-reward">' + rwList(chPaid.reward).map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div></div>' : '') +
      (nxt && !unlocked(nxt) && SITES[nxt].needText && !SITES[ex.site].endText ? '<p><b class="red">任务：' + SITES[nxt].needText + '。</b></p>' : '') +
      (UNLOCK[ex.site] && !SITES[ex.site].endText ? '<p><b class="red">「' + UNLOCK[ex.site] + '」已开放！</b>' + (ex.site === 'storage' ? '<br><span class="hint">在荆楚号 · 荆门 · 物资仓储里进入</span>' : ex.site === 'medal' ? '<br><span class="hint">在荆楚号 · 黄冈 · 学院部里进入</span>' : '') + '</p>' : '') +
      '<p>' + (SITES[ex.site].endText ? SITES[ex.site].endText : nxt && !unlocked(nxt) ? '完成任务后，下一段「' + SITES[nxt].chapter.split(' · ')[1] + '」就会开放。' : nxt ? (SITES[nxt].event ? '活动任务「' : SITES[nxt].side ? '支线「' : '下一段「') + SITES[nxt].chapter.split(' · ')[1] + '」已解锁，可在星际探索 · ' + nxtP.name + (SITES[nxt].dept ? ' · ' + DEPTS[SITES[nxt].dept][0] : '') + '中继续。' : '后续剧情正在制作中。') + '</p>' +
      '</div><div class="row vn-endactions">' + (intro ? (INTRO_SITES.indexOf(ex.site) >= 0 && INTRO_SITES[INTRO_SITES.indexOf(ex.site) + 1] ? '<button type="button" class="btn primary" data-vn="inext" data-nx="' + INTRO_SITES[INTRO_SITES.indexOf(ex.site) + 1] + '">继续下一段</button>' : '<button type="button" class="btn primary" data-vn="enter">进入游戏</button>')
        : ex.arc ? '<button type="button" class="btn" data-vn="replay">重温一遍</button>' + (ex.arcQ && ex.arcQ.length ? '<button type="button" class="btn" data-vn="next" data-nx="' + ex.arcQ[0] + '">连播下一段：' + esc(SITES[ex.arcQ[0]].chapter) + '</button>' : '') + '<button type="button" class="btn primary" data-vn="exit">返回剧情回顾</button>'
        : '<button type="button" class="btn" data-vn="replay">重温一遍</button>' + (nxt && unlocked(nxt) ? '<button type="button" class="btn" data-vn="next" data-nx="' + nxt + '">继续下一段</button>' : '') + '<button type="button" class="btn primary" data-vn="exit">' + (SITES[ex.site].dept ? '返回区域' : '返回地点') + '</button>') + '</div></div>';
    syncBtns();
    HSREWARD.reveal($('vn-end'), '.vn-reward > span');
    var endButton = $('vn-end').querySelector('.vn-endactions .primary');
    if (endButton) endButton.focus({ preventScroll: true });
  }
  function syncBtns() { var a = $('vn-auto'), s = $('vn-skip'); if (a) a.classList.toggle('on', ex.auto); if (s) s.classList.toggle('on', ex.skip); }
  function setUiOff(on) { var v = $('vn'); if (!v) return; v.classList.toggle('ui-off', on); if (on) { ex.autoWas = ex.auto; ex.auto = false; stopTimers(); if (ex.typing) doneTyping(); syncBtns(); } }
  function vnClick(e) {
    if ($('vn') && $('vn').classList.contains('ui-off') && e.target.closest('#vn')) { setUiOff(false); return; }
    if (e.target.closest('.vf-ally')) { var cb = $('vn-pick').querySelector('[data-vnally]'); if (cb) setTimeout(function () { ex.allyOff = !cb.checked; }, 0); return; }   // 助战勾选框：不要触发「下一句」
    var b = e.target.closest('button');
    if (b && b.dataset.ch) { prog(ex.site).ch = b.dataset.ch; ex.i++; show(); return; }
    if (b && b.dataset.pk) { ex.pickSel = b.dataset.pk; openPick(); return; }
    if (b && b.dataset.vn) {
      var a = b.dataset.vn;
      if (a === 'fight') { startFight(b.dataset.fk); return; }
      if (a === 'pickok' && ex.pickSel) { if (acc.starter) { ex.i++; show(); return; } if (ex.picking) return; ex.picking = true; pickStarter(ex.pickSel, function () { ex.picking = false; ex.i++; show(); }); setTimeout(function () { ex.picking = false; }, 8000); return; }
      if (a === 'exit' && ex.arc) { stopTimers(); ex.mode = null; ex.arc = false; ex.arcQ = []; ex.view = 'archive'; renderExplore(); return; }
      if (a === 'exit') { stopTimers(); ex.mode = null; ex.planet = SITES[ex.site].planet; if (SITES[ex.site].fpart) ex.fpart = SITES[ex.site].fpart; if (SITES[ex.site].dept) { ex.view = 'area'; ex.area = SITES[ex.site].dept; } else ex.view = 'sites'; renderExplore(); return; }
      if (a === 'replay') { startVN(ex.site, 'replay', ex.host, true); return; }
      if (a === 'next' && ex.arc && ex.arcQ && ex.arcQ[0] === b.dataset.nx) ex.arcQ.shift();
      if (a === 'next') { startVN(b.dataset.nx, 'replay', ex.host, prog(b.dataset.nx).done || !prog(b.dataset.nx).at); return; }
      if (a === 'needok') { var nst = SCRIPT[ex.site][ex.i]; if (nst && nst.needType && !teamHasType(nst.needType)) { toast('出战配队里还没有' + [].concat(nst.needType).filter(function (x) { return !teamHasType(x); }).join('系、') + '系精灵。'); return; } $('vn-pick').hidden = true; $('vn-box').classList.remove('wait'); next(); return; }
      if (a === 'coolingTeam') { stopTimers(); go('bag'); return; }
      if (a === 'wearDiveHelmet') {
        HSWARDROBE.selectSlot('head');
        ui.itTab = 'wardrobe'; ui.itSel = null; ui.itMsg = '';
        go('items');
        var helmet = $('pg-items').querySelector('[data-wear-item="' + WARDROBE.DIVE_HELMET.id + '"]');
        if (helmet) helmet.focus();
        return;
      }
      if (a === 'riceSource') { var rs = SCRIPT[ex.site][ex.i]; if (!rs || !rs.pay || rs.pay.source !== 'flora') return; stopTimers(); ex.mode = null; ex.planet = 'flora'; ex.view = 'sites'; ex.fpart = 'catch'; go('explore'); return; }
      if (a === 'checkType') {
        var cs = SCRIPT[ex.site][ex.i], checkSite = ex.site; if (!cs || !cs.needAnyType || !cs.check) return;
        b.disabled = true;
        txRun('story', { a: 'checkType', site: checkSite, id: cs.check }, function () { if (ex.site !== checkSite || !$('vn-pick') || ex.mode !== 'replay') return; $('vn-pick').hidden = true; $('vn-box').classList.remove('wait'); next(); }, function (err) { b.disabled = false; toast(err || '没能确认配队，请重试。'); });
        return;
      }
      if (a === 'pay') {
        var pst = SCRIPT[ex.site][ex.i]; if (!pst || !pst.pay) return;
        if (paidOk(pst.pay)) { $('vn-pick').hidden = true; $('vn-box').classList.remove('wait'); next(); return; }
        b.disabled = true;
        txRun('story', { a: 'pay', site: ex.site, id: pst.pay.id }, function () { renderRes(); $('vn-pick').hidden = true; $('vn-box').classList.remove('wait'); next(); }, function (err) { b.disabled = false; toast(err || '没能交出去，请稍后再试。'); });
        return;
      }
      if (a === 'enter') { finishIntro(); return; }
      if (a === 'inext') { startVN(b.dataset.nx, 'intro', ex.host, true); return; }
      if (a === 'auto') { ex.auto = !ex.auto; ex.skip = false; syncBtns(); if (ex.auto && !ex.typing && !ex.tick) ex.timer = setTimeout(next, 600); return; }
      if (a === 'skip') { ex.skip = !ex.skip; ex.auto = false; syncBtns(); if (ex.skip) { if (ex.typing) doneTyping(); next(); } return; }
      if (a === 'log') { openLog(); return; }
      if (a === 'hide') { setUiOff(true); return; }
      if (a === 'logx') { $('vn-log').hidden = true; return; }
      return;
    }
    if (e.target.closest('#vn-log') || e.target.closest('#vn-end') || e.target.closest('.vn-top') || e.target.closest('#vn-pick')) return;
    if (!e.target.closest('#vn')) return;
    if (ex.skip) { ex.skip = false; syncBtns(); return; }
    next();
  }
  function openLog() {
    var l = $('vn-log');
    l.innerHTML = '<div class="vn-loghead"><b>对话记录</b><button type="button" class="btn ghost" data-vn="logx">关闭</button></div><div class="vn-logbody">' +
      (ex.log.length ? ex.log.map(function (x) { return '<p>' + (x.n ? '<b>' + esc(x.n) + '</b>' : '<i>旁白</i>') + esc(x.t) + '</p>'; }).join('') : '<p class="hint">还没有对话。</p>') + '</div>';
    l.hidden = false; var body = l.querySelector('.vn-logbody'); body.scrollTop = body.scrollHeight;
  }
  document.addEventListener('keydown', function (e) {
    var vn = $('vn'); if (!vn || !ex.mode) return;
    if (ex.mode === 'replay' && page !== 'explore') return;
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (vn.classList.contains('ui-off')) { if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape' || e.key === 'h' || e.key === 'H') { e.preventDefault(); setUiOff(false); } return; }
    if ((e.key === 'h' || e.key === 'H') && $('vn-end').hidden) { setUiOff(true); return; }
    if (e.key === ' ' || e.key === 'Enter') {
      if (e.target.closest && e.target.closest('button')) return;
      e.preventDefault(); if (!$('vn-log').hidden || !$('vn-end').hidden || !$('vn-pick').hidden) return; next();
    } else if (e.key === 'Escape' && !$('vn-log').hidden) $('vn-log').hidden = true;
  });

  /* ---------- 拜访别人的茶室：挑战茶室里展示的精灵 ----------
   * 每天前 5 场各奖励 1000 累积经验（进经验背包），赢输都算，认输不算；0 点刷新 */
  var TEA_DAILY = PVE.TEA_DAILY, TEA_EXP = PVE.TEA_EXP;
  function teaLeft() { var t = acc && acc.teaFight; return t && t.d === todayKey() ? Math.max(0, TEA_DAILY - (t.n || 0)) : TEA_DAILY; }
  function teaFight(opt) {
    if (srvMode() && opt.user) return pveRemote('tea', { owner: opt.user }, { bg: BG.tea_p, back: '基地', pre: function () { ['holo', 'log', 'bag', 'store', 'release', 'dex', 'items', 'social', 'explore'].forEach(function (pg) { $('pg-' + pg).hidden = true; }); closePersonal(false); } }, function (e, res) {
      ex.fighting = false; document.body.classList.remove('story-fight');
      var r = e && e.rep, msg = '', quit = !!(e && e.quit);
      if (!r) msg = res === 'void' ? '这场对战作废了，不计入奖励次数。' : '';
      else if (r.quit) msg = '认输的茶室对战不计入奖励次数。';
      else if (r.exp) msg = '茶室对战奖励：累积经验 +' + fmt(r.exp) + '，已放进经验背包。今天还能领 ' + r.left + ' 次。';
      else msg = '今天的 ' + TEA_DAILY + ' 次茶室对战奖励已经领完了，明天 0 点刷新。';
      go('social');
      if (msg) setTimeout(function () { toast(msg); }, 300);
      if (opt.onDone) opt.onDone(r ? r.res : res, quit);
    });
    var team = (acc.teams[acc.active] || []).map(mon).filter(Boolean);
    if (!team.length) team = acc.mons.slice(0, 1);
    var p = team.slice(0, TEAM_SIZE).map(storyMon);
    stopTimers(); ex.fighting = true; document.body.classList.add('story-fight');
    ['holo', 'log', 'bag', 'store', 'release', 'dex', 'items', 'social', 'explore'].forEach(function (pg) { $('pg-' + pg).hidden = true; });
    $('pg-arena').hidden = false; closePersonal(false);
    window.HSBATTLE.start({ kind: 'tea', p: p, a: opt.foe, foe: opt.owner + '的基地', bg: BG.tea_p, back: '基地', onEnd: function (res, seen, downs, quit) {
      ex.fighting = false; document.body.classList.remove('story-fight');
      var msg = '';
      if (quit) msg = '认输的茶室对战不计入奖励次数。';
      else if (teaLeft() > 0) {
        var t = acc.teaFight && acc.teaFight.d === todayKey() ? acc.teaFight : { d: todayKey(), n: 0 };
        t.n++; acc.teaFight = t; earn('tea', t.d + ':' + t.n, { exp: TEA_EXP }); save();
        msg = '茶室对战奖励：累积经验 +' + fmt(TEA_EXP) + '，已放进经验背包。今天还能领 ' + teaLeft() + ' 次。';
      } else msg = '今天的 ' + TEA_DAILY + ' 次茶室对战奖励已经领完了，明天 0 点刷新。';
      go('social');
      setTimeout(function () { toast(msg); }, 300);
      if (opt.onDone) opt.onDone(res, quit);
    } });
  }

  /* ---------- 精灵大乱斗（竞技对战的第三种模式，联网） ----------
   * 6 只精灵统一 LV60、学会所有隐藏技能、配招为技能表的最后 4 个、无学习力，性格由服务器随机
   * 胜者 2000、败者 1000 累积经验（平局各 1000；自己认输或自己掉线没有奖励），每天最多 20000 */
  var BRAWL_WIN = 2000, BRAWL_LOSE = 1000, BRAWL_CAP = 20000, BRAWL_LV = 60;
  function brawlSpec(raw) {
    var s = raw && SPMAP[raw.sid]; if (!s) return null;
    var all = s.moves.concat(s.hidden).filter(function (n, i, a) { return M[n] && a.indexOf(n) === i; });
    var f = form({ sid: raw.sid, lv: BRAWL_LV });
    return { id: raw.sid, lv: BRAWL_LV, moves: all.slice(-4), nick: f.name, img: f.img, ev: {}, nat: raw.nat && NATURES[raw.nat] ? raw.nat : null };
  }
  function brawlToday() { return acc.brawlExp && acc.brawlExp.d === bjDay() ? acc.brawlExp.n || 0 : 0; }
  function brawlReward(result, noReward, id, cb) {   // 奖励由服务器按它记下的对局结果发（交易 brawlRw，见 grow.js）
    var first = !brawlPlayed();
    var fin = function (r) {
      if (!noReward) { dailyNote('brawl'); dailyNote('brawlWin'); }   // 进度由交易加（grow.js）
      if (!noReward && first && brawlPlayed()) setTimeout(function () { toast('完成了第一场精灵大乱斗！随时可以再来和其他船员对战。'); }, 4200);
      renderRes(); if (cb) cb(r);
    };
    txRun('brawlRw', { id: String(id || '') }, function (r) { fin({ want: r.want, give: r.give, today: r.today, cap: r.cap }); }, function () { fin({ want: 0, give: 0, today: brawlToday(), cap: BRAWL_CAP }); });
  }

  /* ---------- 给社交页（social.js）用的接口 ---------- */
  window.HSACC = {
    publicMonProfile: publicMonProfile, talentsHTML: talentsHTML, lifeHTML:lifeHTML,
    socialTaskName: function (kind, id) { var t = kind === 'story' ? SITES[id] : kind === 'quest' ? WQ.find(function (q) { return q.id === id; }) : QST.DAILY[id]; return t ? t.chapter || t.t || t.name || t.n || id : '任务'; },
    contestHTML: sarenaPage, contestOpen: function () { return planetOpen(planetOf('sarena')); }, seasonNoticeAck: function (ok, fail) { txRun('rankSeasonNotice', {}, ok, fail); },
    arenaStories:arenaStories, playArenaStory:playArenaStory, arenaArrows:function () { return shipWalkArrows('孝感'); },
    arenaOpen: arenaOpen, goRank: function () { if (!arenaOpen()) { toast('完成荆楚号 · 孝感大厅支线后开放平衡排位'); return false; } go('arena', 'rank'); return true; },
    activity: function () {
      if (document.hidden) return { kind:'away' };
      if ($('helena-snow')) return { kind:'snow' };
      if ($('hotpot-dlg') && window.HSHOTPot && HSHOTPot.cooking()) return { kind:'hotpot' };
      if ($('xmas-snow-activity')) return { kind:'snowPanel' };
      if ($('xmas-highland')) return { kind:'highland' };
      if ($('xmas-knight')) return { kind:'knight' };
      if ($('wiki-dlg')) return { kind:'wiki' };
      if ($('xmas-story') || page==='explore' && ex.view==='vn') return { kind:'story' };
      if (page === 'arena') return { kind:'arena',id:window.HSARENA && HSARENA.current() || 'home' };
      if (page === 'explore') {
        if (['home','farm','summon','nursery','forge','spa','tower'].indexOf(ex.view)>=0) return { kind:ex.view };
        if (ex.view === 'boss' || ex.view === 'weekly') return { kind:'boss',id:ex.bossK || ex.boss };
        if (ex.view === 'field') return { kind:'field',id:ex.region };
      }
      return { kind:'page',id:page };
    },
    closePersonal: closePersonal, acc: function () { return acc; }, ready: ready, save: save, toast: toast, go: go, page: function () { return page; }, renderRes: renderRes, rewardShown:igSeen,
    goHotpot: function (exchange) {
      var id = exchange ? 'edinburgh_princes_street' : 'edinburgh_hotpot';
      openEarthPlace('edinburgh', EARTH_PLACES.edinburgh.scenes.findIndex(function (s) { return s[0] === id; }));
    },
    hotpotTx: function (args, done, fail) { txRun('hotpot', args, function (r) { renderRes(); done(r); }, fail); },
    goGraduation: function (after) {
      openEarthPlace('edinburgh', EARTH_PLACES.edinburgh.scenes.findIndex(function (s) { return s[0] === WARDROBE.PHOTO_SCENE; }), after);
    },
    graduationTx: function (args, done, fail) { txRun('wardrobe', Object.assign({ a:'graduate' }, args), done, fail); },
    starflightTx: function (args, done, fail) { txRun('starflight', args, function (r) { if (r.result) renderRes(); done(r); }, fail); },
    vocabularyTx: function (args, done, fail) { txRun('vocabulary', args, function (r) { renderRes(); done(r); }, fail); },
    nurseryGiftTx: function (args, done, fail) {
      txRun('nurseryGift', args, function (r) { if (args.a === 'claim') igSeen(); renderRes(); nurseryRefresh(); done(r); }, fail);
    },
    farmOpen: farmOpen, farmBackground: FARM_BG, farmVisitorRoom: farmVisitorRoom, farmRules: farmRulesHTML, itemName: itemName,
    goFarm: function () { if (!farmOpen()) { toast('读完「伟大的种植园」支线后开放。'); return; } ex.planet = 'jingchu'; ex.area = '恩施'; ex.view = 'farm'; ex.fpanel = null; go('explore'); },
    farmRefresh: function () { if (page === 'explore' && ex.view === 'farm') farmRefresh(); },
    farmStolen: function (m) {
      var p = acc && acc.farm && acc.farm.plots && acc.farm.plots[m.i];
      if (!p || p.t !== m.plantedAt) return;
      p.st = Math.max(p.st | 0, m.stolen | 0); p.sb = Array.isArray(p.sb) ? p.sb : []; if (p.sb.indexOf(m.user) < 0) p.sb.push(m.user);
      if (page === 'explore' && ex.view === 'farm') farmRefresh([m.i]);
    },
    farmSteal: function (owner, i, ok, fail) { txRun('farmSteal', { owner: owner, i: i }, function (r) { renderRes(); if (ok) ok(r); }, fail); },
    layoutCollection: function (kind, cols, rows) {
      if (!ready() || page !== kind) return;
      var state = collectionState(kind); if (state.cols === cols && state.rows === rows) return;
      var first = state.anchor;
      state.cols = cols; state.rows = rows; state.size = cols * rows; state.page = Math.floor(first / state.size);
      if (kind === 'store') renderStore(); else if (kind === 'release') renderRelease(); else if (kind === 'dex') renderDex2();
    },
    layoutItems: function (cols, rows) {
      if (!ready()) return;
      if (ui.itCols === cols && ui.itRows === rows) return;
      var first = (ui.itPage || 0) * (ui.itPageSize || 12);
      var select = $('it-nat'), value = select && select.value, detail = document.querySelector('#pg-items .ib-detail'), scroll = detail ? detail.scrollTop : 0;
      ui.itCols = cols; ui.itRows = rows; ui.itPageSize = cols * rows;
      ui.itPage = Math.floor(first / ui.itPageSize); renderItems();
      select = $('it-nat'); if (select && Array.prototype.some.call(select.options, function (o) { return o.value === value; })) select.value = value;
      detail = document.querySelector('#pg-items .ib-detail'); if (detail) detail.scrollTop = scroll;
    },
    titleName: titleName, mon: mon, fmt: fmt, milRank: milRank, avatarInner: avatarInner, avatarSpec: function () { return avatarCur(); },
    pveStat: function (m, key) { return bagStatParts(m, key, 'pve').value; },
    npcPlan: npcPlan, npcHome: npcHome,
    sendMail: sendMail, openMailbox: openMailbox,
    rankToday: rankToday, adopt: adoptAcc, patch: patchAcc, RANK_EXP: { exp: RANK_EXP, n: RANK_EXP_N, token: RANK_TOKEN }, tokenBarHTML: tokenBarHTML, openTokenShop: openTokenShop, rankRwHTML: rankRwHTML, openQuests: openQuests, gender: gender,
    brawlOpen: brawlOpen, brawlSpec: brawlSpec, brawlReward: brawlReward, brawlToday: brawlToday, BRAWL: { win: BRAWL_WIN, lose: BRAWL_LOSE, cap: BRAWL_CAP, lv: BRAWL_LV },
    // 平衡模式切磋：LV60、性格无修正、没有学习力和纹章，技能可以从全部技能里选（没选就用竞技对战里记住的配招）
    balSpec: function (raw) {
      var s = raw && SPMAP[raw.sid]; if (!s) return null;
      var own = s.moves.concat(s.hidden);
      var mv = (raw.moves || []).filter(function (n, i, a) { return M[n] && own.indexOf(n) >= 0 && a.indexOf(n) === i; }).slice(0, 4);
      if (!mv.length) mv = window.HSBATTLE && HSBATTLE.loadout ? HSBATTLE.loadout(raw.sid) : s.def.slice();
      var f = form({ sid: raw.sid, lv: BAL_LV });
      return { id: raw.sid, lv: BAL_LV, moves: mv, nick: f.name, img: f.img, ev: {}, nat: null };
    },
    BAL_LV: BAL_LV, speciesN: speciesN, homeOpen: homeOpen,
    homeRefresh: function () { if (page === 'explore' && ex.view === 'home' && !ex.fighting && !ex.baseEdit && document.querySelector('.home-room')) renderHome(); },
    goHome: function () { if (!homeOpen()) { toast('读完星际探索 · 荆楚号 · 天门「陆羽茶室」支线后，才有自己的茶室。'); return; } ex.planet = 'jingchu'; ex.area = '天门'; ex.view = 'home'; go('explore'); },
    // 参加过一次竞技征召（支线任务「竞技征召」用）
    noteDraft: function () { if (!acc.stats) acc.stats = {}; acc.stats.drafts = (acc.stats.drafts || 0) + 1; save(); },
    teaFight: teaFight, teaLeft: teaLeft, TEA_DAILY: TEA_DAILY, TEA_EXP: TEA_EXP,
    // 去好友基地偷经验（2026-11-03，规则在 js/engine/grow.js）
    homeStolen: function (u, user, n) {   // 好友刚偷走了基地里一只精灵的经验（服务器推送）：本机记录跟着扣，基地画面就地更新
      if (!acc || !(n > 0)) return;
      var H = home(), x = H.mons.filter(function (y) { return y && y.u === u; })[0]; if (!x) return;
      x.st = (x.st | 0) + n; x.sb = (Array.isArray(x.sb) ? x.sb : []).concat([String(user || '')]).slice(-100); save();
      if (ex.view !== 'home') return;
      H.mons.forEach(function (y, i) { var t = document.querySelector('[data-htag="' + i + '"]'); if (t) t.innerHTML = homeTag(y); });
      var b = document.querySelector('.home-room .hm-fig[data-hu="' + u + '"] .hm-ready'); if (b) b.outerHTML = homeReadyBub(x);
    },
    homeSteal: function (owner, u, ok, fail) { txRun('homeSteal', { owner: owner, u: u }, function (res) { renderRes(); if (ok) ok(res); }, fail); }, homePos: HOME_POS, baseRoom: baseRoomHTML, baseMonPos: baseMonPos, baseFigW: baseFigW,
    view: function (m) { var f = form(m); return { name: f.name, img: f.img, stage: f.stage, shiny: f.shiny }; },
    // 把服务器发来的精灵资料变成对战用的精灵（逐项检查，不信任外来数据）
    spec: function (raw) {
      var s = raw && SPMAP[raw.sid]; if (!s) return null;
      var lv = Math.max(1, Math.min(100, Math.round(+raw.lv || 1)));
      var own = s.moves.concat(s.hidden);
      var mv = (raw.moves || []).filter(function (n, i, a) { return M[n] && own.indexOf(n) >= 0 && a.indexOf(n) === i; }).slice(0, 4);
      if (!mv.length) mv = defaultMoves(raw.sid, lv, []);
      var ev = {}; STAT_KEYS.forEach(function (k) { var v = raw.ev && +raw.ev[k]; if (v > 0) ev[k] = Math.min(300, Math.round(v)); });
      var iv = ivOk(raw.iv) ? STAT_KEYS.reduce(function (o, k) { o[k] = raw.iv[k]; return o; }, {}) : null;   // 没带天赋的按满天赋
      var f = form({ sid: raw.sid, lv: lv, shiny: shinyV(raw.shiny) });
      return { id: raw.sid, lv: lv, moves: mv, nick: f.name, img: f.img, shiny: shinyV(raw.shiny), ev: ev, iv: iv, nat: raw.nat && NATURES[raw.nat] ? raw.nat : null, emblem: raw.emblem && EMBLEMS[raw.sid] ? EMBLEMS[raw.sid].m : null };
    },
    shopOffer: shopOffer,
    christmasTx: function (args, ok, fail) { txRun('christmas', args, ok, fail); },
    goChristmas: goChristmas,
    goHelena: function (scene) { if (!PVE.helenaOpen(acc)) return; planetMapEnter('helena', 'hl_castle', scene == null ? 0 : scene); },
    goWonderland: function (after) { if (!CHRISTMAS.wonderOpen(acc)) { toast('先接通杂货铺角落的管道'); return; } planetMapEnter('helena', 'hl_wonderland', 0, null, { after: after }); },
    fightChristmasKnight: fightChristmasKnight,
    highlandTx: function (args, ok, fail) { txRun('highland', args, ok, fail); },
    goHighland: function (after) { if (!HIGHLAND.open(acc)) { toast('击败一次bttp后，先点击任意伙伴听完四人对话'); return; } planetMapEnter('helena', 'hl_wonderland', 1, null, { after: after }); },
    fightHighland: fightHighland,
    loginVisit: function (ok, fail) { txRun('loginVisit', {}, ok, fail); },
    signin: function (ok, fail) { txRun('signin', {}, ok, fail); },
    resumePending: function () { return srvMode() && (!pveChecked || pveResumeBusy); },
    inBattle: function () { return battlePending() || !$('battle').hidden; },
    rewardPending: function () { return REW.capture; },
    cancelDestinationLoad: cancelDestinationLoad,
    // 联网切磋：像剧情对战一样切到对战画面，锁住其他大栏
    enterBattle: function () {
      stopTimers(); ex.fighting = true; document.body.classList.add('story-fight');
      ['holo', 'log', 'bag', 'store', 'release', 'dex', 'items', 'social', 'explore'].forEach(function (p) { $('pg-' + p).hidden = true; });
      $('pg-arena').hidden = false; closePersonal(false);
    },
    leaveBattle: function () { ex.fighting = false; document.body.classList.remove('story-fight'); go('social'); }
  };

  /* ---------- 界面音乐：按当前所在的界面选曲（对战中由战斗音乐盖过，见 js/ui/audio.js） ---------- */
  var FLORA_SCENES = { flora: 1, floraGrass: 1, floraForest: 1 };
  var earthBgmPlaylist = null, earthBgmPick = null;
  function earthPlaceBgm() {
    var place = page === 'explore' && ex.view === 'earthPlace' && EARTH_PLACES[ex.earthPlace];
    var local = place && place.scenes[ex.earthScene][2];
    var playlist = Array.isArray(local) ? local : null;
    if (playlist !== earthBgmPlaylist) {
      earthBgmPlaylist = playlist;
      earthBgmPick = playlist ? playlist[Math.floor(Math.random() * playlist.length)] : null;
    }
    return place ? earthBgmPick || local || place.music || 'earth' : null;
  }
  function sceneNow() {
    var earth = earthPlaceBgm();
    var vb = vnBgm(); if (vb) return vb;   // 剧本里逐行指定的曲目（bgm 字段）优先，瘴气化之后重读也按剧本放
    var k = sceneNowRaw(earth);
    if ((page === 'explore' && ex.view === 'home') || (page === 'social' && window.HSSOCIAL && HSSOCIAL.visitBgm && HSSOCIAL.visitBgm())) return k;   // 茶室音乐按选的曲目原样放，不受瘴气化替换（Flora1 = 草甸、Flora2 = 丛林）
    return FLORA_SCENES[k] && floraFallen() ? 'floraFallen' : k;   // 第八段结尾瘴气化之后，芙罗拉星的界面音乐统一换成 floraFallen（flora3-TheGreatCover）
  }
  // 剧本行可以写 bgm: '曲目键'（见 audio.js 的 TRACKS/SCENES），从这一行起一直生效，直到下一个写了 bgm 的行；'silence' 表示停止音乐
  function vnBgm() {
    if (!(ex.site && SCRIPT[ex.site] && $('vn') && (page === 'explore' || ex.mode === 'intro') && (ex.mode === 'intro' || (ex.mode === 'replay' && ex.view === 'vn')))) return null;
    return carry(Math.min(ex.i || 0, SCRIPT[ex.site].length - 1), 'bgm', null);
  }
  function sceneNowRaw(earth) {
    var vnSite = ex.site && SITES[ex.site] && (ex.mode === 'intro' || (ex.mode === 'replay' && ex.view === 'vn')) ? SITES[ex.site].planet : null;
    if (vnSite === 'helena' || (page === 'explore' && ((ex.view === 'sites' && ex.planet === 'helena') || (ex.view === 'field' && regionById(ex.region) && regionById(ex.region).planet === 'helena')))) return 'christmasEve';
    if (vnSite === 'earth') return 'earth';   // 地球上的剧情（含序章）
    if (earth) return earth;
    if (!ready()) return 'ui';
    if (document.querySelector('.sum-anim')) return 'summon';   // 2026-11-01：召唤曲只在召唤动画里放，召唤页面用默认的曲子
    if (page === 'arena') return 'arena';              // 竞技大厅
    if (page === 'holo') return mmLive() ? 'mingTheme' : 'ui';
    if (page === 'explore' && ex.view === 'endless') return 'mingTheme';   // 无尽作战（2026-11-02）   // 全息作战（大型活动展厅）
    if (page === 'explore' && ex.view === 'home') return homeBgm();
    if (page === 'explore' && ex.view === 'farm') return 'garden';
    if (page === 'explore' && ex.view === 'spa') return spaBgm();   // 温泉：默认 spa，休息室里可以解锁别的   // 自己的茶室：放自己选的茶室音乐
    if (page === 'social' && window.HSSOCIAL && HSSOCIAL.visitBgm) { var vb = HSSOCIAL.visitBgm(); if (vb) return vb; }   // 拜访别人的茶室：放主人选的
    if (page === 'explore') {
      if (vnSite === 'flora') return 'flora';
      // 2026-10-31：第十八段里见过玫瑰星云之后，坎伯兰星的所有地方（星球界面、剧情页、野外、古代神殿、BOSS页）都换成 Cumberland5
      if (prog('kb8').done) {   // 2026-11-01：第二章通关后，坎伯兰星的曲子变回原来的；只有深海区（野外和奥多亚克BOSS页）从 Cumberland3 换成 Cumberland4
        if (vnSite === 'kamble' || (ex.view === 'sites' && ex.planet === 'kamble')) return 'kb';
        if (ex.view === 'boss' && BOSSES[ex.boss] && BOSSES[ex.boss].region === 'kb_deep') return 'kbDeep2';
        if (ex.view === 'field' && regionById(ex.region) && regionById(ex.region).planet === 'kamble') {
          var sck = fields[ex.region] && fields[ex.region].scenes && fields[ex.region].scenes[fields[ex.region].scene];
          if (sck && sck.bgKey === 'kb_temple') return 'temple';
          return ex.region === 'kb_sea' ? 'kbShallow' : ex.region === 'kb_surf' ? 'kbSurface' : ex.region === 'kb_deep' ? 'kbDeep2' : 'kb';
        }
      }
      var kbArea = vnSite === 'kamble' || (ex.view === 'sites' && ex.planet === 'kamble') || (ex.view === 'field' && ex.region !== 'kb_deep' && regionById(ex.region) && regionById(ex.region).planet === 'kamble');   // 深海区（野外和奥多亚克BOSS页）维持原来的曲子（保卫战开始后是 Cumberland4）
      if (kbArea && nebulaSeen()) return 'kbDeep3';
      if (vnSite === 'kamble') return 'kb';
      if (ex.view === 'mmArena' || ex.view === 'mmGacha') return 'mingTheme';
      if (ex.view === 'field' && ex.region === 'pp_city') return 'pompeiiCity';   // 2026-11-03：庞贝星 · 饮火城
      if (ex.view === 'field' && ex.region === 'pp_lava') return 'pompeiiField';   // 庞贝星 · 熔岩原
      if (ex.view === 'sites' && ex.planet === 'pompeii') return 'pompeii';   // 庞贝星主界面
      if (ex.view === 'field' && ex.region === 'fl_record') return 'floraFallen';
      if (planetLabHere()) return 'floraLab';
      if (ex.view === 'sites' && ex.planet === 'flora') return 'flora';
      if (ex.view === 'field' && fields[ex.region] && regionById(ex.region) && regionById(ex.region).planet === 'flora') {   // 芙罗拉星野外：草甸放 floraGrass，丛林放 floraForest
        var rid_ = regionById(ex.region).id;
        return rid_ === 'grass' ? 'floraGrass' : rid_ === 'forest' ? 'floraForest' : 'flora';
      }
      if (ex.view === 'boss' && BOSSES[ex.boss] && BOSSES[ex.boss].planet === 'flora') return 'flora';
      if (ex.view === 'boss' && BOSSES[ex.boss] && BOSSES[ex.boss].region === 'kb_deep') return 'kbDeep';   // 奥多亚克的BOSS页
      if (ex.view === 'field' && fields[ex.region] && fields[ex.region].scenes) { var sc_ = fields[ex.region].scenes[fields[ex.region].scene]; if (sc_ && sc_.bgKey === 'kb_temple') return 'temple'; }   // 坎伯兰星 · 古代神殿
      if ((ex.view === 'sites' && ex.planet === 'kamble') || (ex.view === 'field' && regionById(ex.region) && regionById(ex.region).planet === 'kamble')) { if (kbwOpenC()) return 'kbDeep2'; }   // 2026-10-31：坎伯兰星保卫战开始后，星球界面和野外都放 Cumberland4
      if (ex.view === 'sites' && ex.planet === 'kamble') return 'kb';   // 坎伯兰星界面
      if (ex.view === 'field' && regionById(ex.region) && regionById(ex.region).planet === 'kamble') return ex.region === 'kb_sea' ? 'kbShallow' : ex.region === 'kb_surf' ? 'kbSurface' : ex.region === 'kb_deep' ? 'kbDeep' : 'kb';   // 2026-10-19：水面换成 Cumberland1Surface
    }
    return 'ui';
  }
  function nebulaSeen() { var p7 = prog('kb7'); if (p7.done) return true; var i7 = (SCRIPT.kb7 || []).findIndex(function (st) { return st.battle === 'nebula'; }); return i7 >= 0 && p7.at >= i7; }
  function bgmScene() { if (window.HSAUDIO && HSAUDIO.scene) HSAUDIO.scene(sceneNow()); }
  setInterval(bgmScene, 500);

  // 2026-11-03：每次打开游戏（登录后）默认进自己的基地；基地还没开放的照旧回到上次的页面
  if (ready() && homeOpen()) { page = 'explore'; ex.planet = 'jingchu'; ex.area = '天门'; ex.view = 'home'; ex.mode = null; }
  if (ready() && page === 'items') { page = 'log'; go('items'); }
  renderTop(); syncBattle(); bgmScene();
})();
