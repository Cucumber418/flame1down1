/* 图鉴的获取途径供前端展示和船员规划共用。 */
var MON_SOURCES = (function () {
  'use strict';
  var SUM_RARE = { text: '圣晶石召唤：随机获得稀有精灵精元，在精灵保育仓孵化', go: 'summon|saint' };
  var SOURCES = {
    aka: [{ text:'登上荆楚号后，到鄂州港找 Cumber，收下她送的 LV10 阿卡。每个账号可领一次。', go:'port-cumber' },
      { text:'首次领取后，荆楚号各个场景偶尔会出现可捕捉的 LV8–12 野生阿卡。' }],
    fata: [{ text: '稀有精灵大拜年（12月20日—1月15日）。轮到法塔出没的小时，可以在指定场景捕捉 LV10 法塔。', go: 'rare-celebration' }],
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
    dragon: [{ text: '即将推出' }],
    inkarm: [{ text: '12月6日起，圣晶石召唤：当期UP邪恶水臂的精元（每抽5%，第50抽必出），保育仓孵化8小时', go: 'up|inkarm' }]
  };
  function special(sid, now) {
    var branch = AKA_REFIT[sid];
    if (branch) return [{ text:'在学院部 · 精灵改装仓，将 LV30 或以上的阿卡用 ' + AKA_REFIT_COST + ' 个' + GROW.USE_ITEMS[branch.mat].name + '改装为 LV1 ' + branch.name + '。', go:'aka-chamber' }];
    if (sid === 'phantom' && SUMMON.banner(now).up !== 'phantom') return [{ text:'叶粒魔种已暂时绝版；已持有的精元仍可孵化，魔化之叶继续在召唤代币商店兑换', go:'summon' }];
    return (SOURCES[sid] || []).slice();
  }

  function wild(sid) {
    var out = [];
    WILD_REGIONS.forEach(function (R) {
      if (R.record) return;
      var base = (WILD_POOLS[R.pool] || []).find(function (w) { return w.sid === sid && w.w > 0; });
      if (base) out.push({ rid:R.id, rare:!!base.rare, weight:base.w });
      else (R.bgs || []).forEach(function (bg) {
        var local = (WILD_SCENE[bg] || []).find(function (w) { return w.sid === sid && w.w > 0; });
        if (local) out.push({ rid:R.id, bg:bg, rare:!!local.rare, weight:local.w });
      });
    });
    return out;
  }

  function category(sid) {
    var routes = (SOURCES[sid] || []).map(function (source) { return (source.go || '').split('|')[0]; });
    if (sid === 'aka' || AKA_REFIT[sid]) return 'normal';
    if (routes.includes('boss') || routes.includes('highland')) return 'boss';
    if (routes.includes('up') || ['moon', 'bone', 'tiago'].includes(sid)) return 'limited';
    if (routes.includes('snowman') || routes.includes('mmgacha') || routes.includes('rare-celebration')) return 'event';
    var fields = wild(sid);
    if (routes.includes('ice') || GROW.relTier(sid) === 1 || fields.some(function (source) { return source.rare; })) return 'rare';
    if (routes.includes('quest') || routes.includes('travel')) return 'quest';
    if (routes.includes('tower')) return 'challenge';
    return fields.length ? 'normal' : 'unavailable';
  }

  return { special:special, wild:wild, category:category };
})();
