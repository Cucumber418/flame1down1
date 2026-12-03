/* 格伦高地：剧情门槛、世界BOSS与兑换，浏览器和服务器共用规则。 */
var HIGHLAND = (function () {
  'use strict';
  var FRIENDS = ['oct', 'unicorn', 'may', 'ace'];
  var FATE_DAMAGE = 5000;
  var SNOW = { daily: 3, limits: [60, 50, 40], crystalChance: .3, essenceCost: 1,
    rewards: [{ energy: 500, exp: 3000, xmasCandy: 5 }, { energy: 800, exp: 5000, xmasCandy: 8 }, { energy: 1200, exp: 8000, xmasCandy: 12 }] };
  function snowDay(a, now) { var d = read(a).snowRewards, date = ACC.dayStr(now); return d && d.date === date ? d : { date: date, used: 0 }; }
  // 部分旧立绘虽然是PNG/WebP，内容仍是线稿；逐形态排除，不能只按扩展名判断。
  var SNOW_UNCOLORED = { dragon: [0,1,2], pluto: [0,1,2], frost: [0,1,2], inkarm: [0,1,2], bone: [0,1,2], aegis: [0,1,2], barren: [0], leafcat: [2] };
  function snowPool() {
    var pool = [];
    SP.concat(EXTRA_SP).forEach(function (s) { if (s.id === 'cooper' || s.artPending) return;
      s.evo.forEach(function (e, st) { if ((SNOW_UNCOLORED[s.id] || []).indexOf(st) >= 0) return; var img = formImg(s, st), name = formRawName(s, st);
        if (name && name.indexOf('?') < 0 && (/\.(png|webp|jpe?g)(?:\?|$)/i.test(img || '') || s.id === 'glen' && st === 0)) pool.push({ sid: s.id, stage: st, name: name, img: img });
      });
    }); return pool;
  }
  function snowRun(a, env) {
    var r = rec(a), old = r.snowRun, date = ACC.dayStr(env.now);
    if (old && old.v === 2 && old.day === date && old.round < 3) return old;
    var first = !r.snowPlayed, pool = snowPool(), special = first || env.rand() < SNOW.crystalChance;
    var rounds = SNOW.limits.map(function (seconds, i) {
      var target;
      if (i === 2 && special) { var st = env.rand() < .5 ? 1 : 2; target = { sid: 'cooper', stage: st, name: formRawName(SPMAP.cooper, st), img: formImg(SPMAP.cooper, st) }; }
      else target = pool.splice(Math.floor(env.rand() * pool.length), 1)[0];
      var order = [0,1,2,3,4,5];
      for (var j = 5; j > 0; j--) { var n = Math.floor(env.rand() * (j + 1)), tmp = order[j]; order[j] = order[n]; order[n] = tmp; }
      return { target: target, order: order, seconds: seconds };
    });
    r.snowPlayed = true; r.snowSeq = (r.snowSeq || 0) + 1;
    return r.snowRun = { v: 2, id: r.snowSeq, day: date, first: first, round: 0, rewarded: null, rounds: rounds };
  }
  function snowTx(a, args, env) {
    if (!snowOpen(a)) return { ok: false, err: '先与莫格伦同行，听完命运的线索' };
    var r = rec(a), date = ACC.dayStr(env.now);
    if (args.a === 'snowBuy') {
      var n = args.n, I = a.items || {}, id = args.id == null ? 'essence' : args.id;
      if (id !== 'essence' && id !== 'stone') return { ok: false, err: '没有这个雪晶石兑换项目' };
      var k = id === 'stone' ? 'cooperStone' : 'e_cooper', count = id === 'stone' ? 500 : 1;
      if (!Number.isInteger(n) || n < 1 || n > 999) return { ok: false, err: '兑换数量应为1–999的整数' };
      if ((I.snowCrystal || 0) < n * SNOW.essenceCost) return { ok: false, err: '雪晶石不足' };
      I.snowCrystal -= n * SNOW.essenceCost; I[k] = (I[k] || 0) + n * count; a.items = I;
      return { ok: true, k: k, n: n * count };
    }
    if (args.a === 'snowStart') return { ok: true, now: env.now, run: JSON.parse(JSON.stringify(snowRun(a, env))) };
    var run = r.snowRun, step = run && run.rounds && run.rounds[run.round];
    if (!run || run.v !== 2 || run.day !== date || run.id !== args.id || run.round !== args.round || !step) return { ok: false, err: '这一局已结束或过期，请重新开始' };
    if (args.a === 'snowBegin') {
      if (step.started == null) { step.started = env.now; step.deadline = env.now + step.seconds * 1000; }
      return { ok: true, now: env.now, run: JSON.parse(JSON.stringify(run)) };
    }
    if (args.a !== 'snowSubmit' || step.started == null || step.done) return { ok: false, err: '先开始本轮堆雪人' };
    var answer = args.answer, success = env.now < step.deadline;
    if (success && (!Array.isArray(answer) || answer.length !== 6 || !answer.every(function (n, i) { return Number.isInteger(n) && n >= 0 && n < 6 && step.order[n] === i; }))) return { ok: false, err: '请将六块拼图放入正确的位置' };
    var reward = { energy: 0, exp: 0, xmasCandy: 0, snowCrystal: 0 }, d = snowDay(a, env.now);
    if (success) {
      if (run.rewarded === null) { run.rewarded = d.used < SNOW.daily; if (run.rewarded) { d.used++; r.snowRewards = d; } }
      if (run.rewarded) {
        var rw = SNOW.rewards[run.round]; reward.energy = rw.energy; reward.exp = rw.exp; reward.xmasCandy = rw.xmasCandy;
        if (run.round === 2 && step.target.sid === 'cooper') reward.snowCrystal = 1;
        a.energy = (a.energy || 0) + rw.energy; a.exp = (a.exp || 0) + rw.exp;
        ACC.addItems(a, { xmasCandy: rw.xmasCandy, snowCrystal: reward.snowCrystal });
      }
    }
    step.done = true; step.success = success; step.reward = reward; run.round++;
    return { ok: true, now: env.now, success: success, reward: reward, practice: run.rewarded === false || run.rewarded === null && d.used >= SNOW.daily, run: JSON.parse(JSON.stringify(run)) };
  }
  function fateReady(a) { return open(a) && !!read(a).intro && (read(a).total || 0) >= FATE_DAMAGE; }
  function snowOpen(a) { return open(a) && !!read(a).fateStory; }
  function snowDone(a, now) { return snowDay(a, now).used >= SNOW.daily; }
  var RULES = { level: 50, hp: 1000000, turns: 20, daily: 5 };
  var SHOP = [
    { id: 'essence', k: 'e_glen', costs: { xmasBell: 10, highlandPt: 1000 } },
    { id: 'talent', k: 'ivGlen', costs: { highlandPt: 200 } },
    { id: 'gneiss', k: 'gneiss', count: 5, costs: { highlandPt: 1 } }
  ];
  function read(a) { return CHRISTMAS.story(a).highland || {}; }
  function ready(a) { var k = CHRISTMAS.story(a).knight; return CHRISTMAS.knightOpen(a) && !!(k && k.wins >= 1); }
  function open(a) { var t = read(a).talks || {}; return ready(a) && FRIENDS.every(function (k) { return !!t[k]; }); }
  function rec(a) { return a.christmasStory.highland || (a.christmasStory.highland = { talks: {} }); }
  function day(a, now) { var d = read(a).day, date = ACC.dayStr(now); return d && d.date === date ? d : { date: date, used: 0, damage: 0 }; }
  function rewards(damage) {
    damage = Math.max(0, Math.floor(damage || 0));
    return { highlandPt: 40 + Math.min(60, Math.floor(damage / 100)), exp: damage > 0 ? 20000 + Math.min(180000, damage * 5) : 0, xmasCandy: damage > 0 ? 10 + Math.min(90, Math.floor(damage / 500)) : 0 };
  }
  TX.add('highland', function (a, args, env) {
    if (!ready(a)) return { ok: false, err: '先在圣诞仙境击败一次鲁普雷希特骑士的召唤精灵' };
    if (args.a === 'talk') {
      if (FRIENDS.indexOf(args.id) < 0) return { ok: false, err: '没有这位伙伴' };
      var r = rec(a); if (!r.talks) r.talks = {}; FRIENDS.forEach(function (id) { r.talks[id] = true; });
      return { ok: true, unlocked: open(a) };
    }
    if (!open(a)) return { ok: false, err: '先点击圣诞仙境中的任意一位伙伴，听完四人的建议' };
    if (args.a === 'intro') { rec(a).intro = true; return { ok: true }; }
    if (args.a === 'fateStory') {
      if (!fateReady(a)) return { ok: false, err: '高地之王试炼历史累计结算伤害达到5000后开放' };
      var record = rec(a); if (!record.fateStory) record.fateStory = env.now;
      return { ok: true, unlocked: true };
    }
    if (['snowStart','snowBegin','snowSubmit','snowBuy'].indexOf(args.a) >= 0) return snowTx(a, args, env);
    if (args.a === 'buy') {
      if (!read(a).intro) return { ok: false, err: '先与格伦高地的莫格伦交谈' };
      var s = SHOP.filter(function (x) { return x.id === args.id; })[0], n = args.n;
      if (!s || !Number.isInteger(n) || n < 1 || n > 999) return { ok: false, err: '兑换数量应为1–999的整数' };
      var I = a.items || {}, keys = Object.keys(s.costs);
      if (keys.some(function (k) { return (I[k] || 0) < s.costs[k] * n; })) return { ok: false, err: '兑换所需的圣诞铃铛或高地的认可不足' };
      keys.forEach(function (k) { I[k] -= s.costs[k] * n; }); I[s.k] = (I[s.k] || 0) + n * (s.count || 1); a.items = I;
      return { ok: true, k: s.k, n: n * (s.count || 1) };
    }
    return { ok: false, err: '没有这个高地活动操作' };
  });
  PVE.MODES.highland = {
    start: function (a, args, env) {
      if (!open(a) || !read(a).intro) return { err: '先完成四位伙伴的对话，再前往格伦高地与莫格伦交谈' };
      if (day(a, env.now).used >= RULES.daily) return { err: '今天的5次挑战已完成，明天再来吧' };
      var team = ACC.team(a); if (!team.length) return { err: '出战配队里还没有精灵' };
      var r = rec(a); r.seq = (r.seq || 0) + 1;
      return { dirty: true, p: team.map(function (m) { return ACC.battleMon(a, m); }),
        a: [{ id: 'glen', lv: RULES.level, maxhp: RULES.hp, nick: '高地之王 · 莫格伦', img: SPRITES.glen,
          moves: ['破石之蹄', '孤高之蹄', '孤王之傲', '碎震裂踢'], boss: { noStatus: 1, noPercent: 1, pp: 99, seen: { noStatus: 1, noPercent: 1 } } }],
        S: { worldBoss: { id: 'glen', limit: RULES.turns, damage: 0 } }, ctx: { id: r.seq },
        opt: { foe: '高地之王 · 莫格伦', diff: '世界BOSS · LV50 · 20回合', bgm: 'boss3', back: '格伦高地' } };
    },
    end: function (a, c, B, env) {
      var out = { res: B.res, quit: B.quit, damage: 0, counted: false }, r = rec(a), S = B.S, w = S && S.worldBoss;
      if ((r.settled || 0) >= c.id) return out;
      r.settled = c.id;
      if (B.quit || B.res !== 'win' || !w || w.id !== 'glen' || !(w.finished || S.sides[1].team[0].fainted)) return out;
      var d = day(a, env.now); if (d.used >= RULES.daily) return out;
      var damage = Number.isSafeInteger(w.damage) && w.damage > 0 ? w.damage : 0, rw = rewards(damage);
      d.used++; d.damage += damage; r.day = d; r.total = (r.total || 0) + damage; r.best = Math.max(r.best || 0, damage); r.runs = (r.runs || 0) + 1;
      ACC.addItems(a, { highlandPt: rw.highlandPt, xmasCandy: rw.xmasCandy }); a.exp = (a.exp || 0) + rw.exp;
      r.last = { at: env.now, damage: damage, reward: rw }; out.damage = damage; out.counted = true; out.reward = rw; out.used = d.used;
      return out;
    }
  };
  return { FATE_DAMAGE: FATE_DAMAGE, fateReady: fateReady, snowOpen: snowOpen, snowDone: snowDone, SNOW: SNOW, snowDay: snowDay, snowPool: snowPool, FRIENDS: FRIENDS, RULES: RULES, SHOP: SHOP, read: read, ready: ready, open: open, day: day, rewards: rewards };
})();
