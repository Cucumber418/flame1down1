/* ==========================================================
 * 精灵培养的规则（2026-10-25）：服务器和浏览器共用
 *
 * 精灵道具（USE_ITEMS）、等级上限、喂经验、分配学习力……这些会改精灵数值的操作，用服务器网址玩时都走交易（js/engine/tx.js 的 TX）：
 * 服务器先在它的存档上算，浏览器再用同样的随机数重放一遍。这里用 TX.add 注册这些交易。
 * ========================================================== */
var GROW = (function () {
  'use strict';
  var EV_TOTAL0 = EV_TOTAL;
  var USE_ITEMS = {
    nameTag: { name: '命名牌', sid: null, kind: 'nameTag', sd: '给一只精灵永久解锁无限次免费改名。', d: '对一只精灵使用后消耗 1 张命名牌，永久解锁这个个体的改名功能。之后在基础信息中点击名字旁的小羽毛，可以无限次免费改名。冶炼坊用 5 个圣晶石合成，或在商城用 20000 能量购买。' },
    ivGlen: { name: '格伦专属天赋重置合剂', sid: 'glen', kind: 'iv2', d: '用于格伦或莫格伦，将六项天赋全部重新随机，每项掷两次取较高值。在格伦高地用200个高地的认可兑换。', none: '先在格伦高地兑换并孵化格伦的精元。' },
    ivReroll: { name: '天赋重组合剂', sid: null, kind: 'iv', d: '把你的任意一只精灵的六项天赋（0~31）全部重新随机。新的天赋可能更高，也可能更低。' },
    natTagore: { name: '泰戈尔性格药剂', sid: 'tagore', kind: 'nat', d: '把你的一只泰戈尔（小胖虎、胖虎也可以）的性格改成你指定的性格。' },
    ev50: { name: '50学习力合剂', sid: null, kind: 'ev', amt: 50, d: '为你的任意一只精灵直接增加 50 点学习力。加进「可分配学习力」，再在精灵资料里自己分配；学习力总量最多 ' + EV_TOTAL0 + '。' },   // 2026-10-27：通用学习力合剂拆成 50、100 两种
    evAny: { name: '100学习力合剂', sid: null, kind: 'ev', amt: 100, d: '为你的任意一只精灵直接增加 100 点学习力。加进「可分配学习力」，再在精灵资料里自己分配；学习力总量最多 ' + EV_TOTAL0 + '。' },
    evTagore: { name: '泰戈尔学习力合剂', sid: 'tagore', kind: 'ev', d: '为你的一只泰戈尔（小胖虎、胖虎也可以）直接增加 100 点学习力。加进「可分配学习力」，再在精灵资料里自己分配；学习力总量最多 ' + EV_TOTAL0 + '。' },
    // 竞技代币商店（2026-10-14）
    ivMoon: { name: '小月亮专属天赋重置药剂', sid: 'moon', kind: 'iv2', d: '只能用在小月亮（朔望月灵也可以）身上。把六项天赋全部重新随机，每一项都会掷两次、取较高的一次，比普通的天赋重组合剂更容易出高天赋。', none: '你还没有小月亮。平衡排位第一次达到铂金时会送一只。' },
    ivBone: { name: '凶骨专属天赋重置药剂', sid: 'bone', kind: 'iv2', d: '只能用在凶骨（骨刃一系都可以）身上。把六项天赋全部重新随机，每一项都会掷两次、取较高的一次，比普通的天赋重组合剂更容易出高天赋。', none: '你还没有凶骨。平衡排位第一次达到王者时会送一只。' },
    natAny: { name: '性格胶囊', sid: null, kind: 'nat', d: '把你的任意一只精灵的性格改成你指定的性格。' },
    evReset: { name: '学习力重置胶囊', sid: null, kind: 'evreset', d: '把一只精灵已经分配的学习力全部退回「可分配学习力」，可以重新分配。' },
    fruit1: { name: '成长果实', sid: null, kind: 'exp', rate: 100, d: '给一只精灵直接增加经验。等级越高，得到的经验越多。' },
    fruit2: { name: '迅速成长果实', sid: null, kind: 'exp', rate: 250, d: '给一只精灵直接增加经验，比成长果实效果更好。等级越高，得到的经验越多。' },
    // 瘴气驱逐战（2026-10-17）：100 个让芙罗拉星三种精灵领悟一个隐藏技能
    earthShard: { name: '地球元素', sid: null, sids: ['leaf', 'squid', 'shroom'], kind: 'jade', cost: 100, sd: '从地球带来的元素结晶。用于三只初始精灵的隐藏技能，以及它们、幻境叶果、幽冥水臂、小月亮、骨刃一系的等级上限突破。', d: '出发前从地球上带来的一小份元素结晶，带着家乡的气息。100 个可以让一只叶粒之果、水臂领主、涅槃方头一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能，解锁后你持有的这一种族都能使用；三只初始精灵、幻境叶果、幽冥水臂、小月亮与骨刃一系达到LV70后，用地球元素突破等级上限，每次500个，LV80后另需圣杯。', none: '你还没有叶粒之果、乌贼领主或涅槃方头。' },
    moonStone: { name: '新月辉石', sid: null, sids: ['moon'], kind: 'jade', cost: 100, sd: '小月亮的专属道具。可以让小月亮领悟隐藏技能；等级上限突破使用地球元素。', d: '一块映着新月微光的石头。100 个可以让一只小月亮一系（朔望月灵也可以）直接领悟一个还没领悟的隐藏技能，解锁后你持有的小月亮都能使用；小月亮一系的等级上限突破使用地球元素，每次500个，LV80后另需圣杯。在竞技代币商店兑换。', none: '你还没有小月亮。平衡排位第一次达到铂金时会送一只。' },
    boneDust: { name: '灵骨粉末', sid: null, sids: ['bone'], kind: 'jade', cost: 100, sd: '骨刃的专属道具。可以让骨刃领悟隐藏技能；等级上限突破使用地球元素。', d: '泛着幽光的骨粉，摸上去凉凉的。100 个可以让一只骨刃一系（凶骨也可以）直接领悟一个还没领悟的隐藏技能，解锁后你持有的骨刃都能使用；骨刃一系的等级上限突破使用地球元素，每次500个，LV80后另需圣杯。在竞技代币商店兑换。', none: '你还没有骨刃一系的精灵。' },
    tgPearl: { name: '虎啸凝珠', sid: null, sids: ['tagore'], kind: 'jade', cost: 100, sd: '困难难度泰戈尔的专属道具。可以让泰戈尔领悟隐藏技能，也能提高泰戈尔的等级上限。', d: '泰戈尔一声虎啸凝成的珠子。100 个可以让一只泰戈尔一系（小胖虎、胖虎也可以）直接领悟一个还没领悟的隐藏技能；泰戈尔达到 LV70 后，也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。首次击败困难难度的泰戈尔得 80 个，日常挑战每次击败得 15 / 30 / 50 个（简单 / 普通 / 困难）。', none: '你还没有泰戈尔（小胖虎、胖虎也算）。击败简单难度的BOSS「泰戈尔」可以领养一只小胖虎。' },
    brTwig: { name: '莠去津', sid: null, sids: ['barren'], kind: 'jade', cost: 100, sd: '荒芜的专属道具。可以让荒芜领悟隐藏技能，也能提高荒芜的等级上限。', d: '从荒芜体内的古代除草程序里提取出的一小瓶药剂，标签上写着「莠去津」。100 个可以让一只荒芜一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；荒芜达到 LV70 后，也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。首次击败普通难度的荒芜得 40 个、困难难度得 80 个，日常挑战每次击败得 15 / 30 / 50 个（简单 / 普通 / 困难）。', none: '你还没有荒芜。击败普通难度的BOSS「荒芜」可以得到LV10枯叶灵。' },
    hrDisk: { name: '星盘', sid: null, sids: ['hauris'], kind: 'jade', cost: 100, sd: '幽灵鱼一系的专属道具。可以让幽灵鱼一系领悟隐藏技能。', d: '击败野外随机出现的幽灵鱼时掉落的小星盘，盘面上的星点会自己转动。100 个可以让一只幽灵鱼一系（幽灵鱼、哈蒙德、哈尔达蒙）直接领悟一个还没领悟的隐藏技能。每击败一只幽灵鱼掉落 50–70 个。', none: '你还没有幽灵鱼一系的精灵。' },
    m_lcleaf: { name: '叶子喵的叶片', sid: null, sids: ['leafcat'], kind: 'jade', cost: 2, sd: '叶子喵一系的隐藏技能解锁道具。', d: '旅行精灵叶子喵身上掉下来的叶片。2 片可以让一只叶子喵一系直接领悟一个还没领悟的隐藏技能；5 片可以在冶炼坊合成叶子喵的精元。', none: '你还没有叶子喵一系的精灵。' },
    odoFin: { name: '先祖鳍甲', sid: null, sids: ['odo'], kind: 'jade', cost: 100, sd: '奥多亚克的专属道具。可以让奥多亚克领悟隐藏技能，也能提高奥多亚克的等级上限。', d: '从深海的奥多亚克身上脱落的一片古老鳍甲，表面刻着看不懂的纹路。100 个可以让一只奥多亚克一系（奥多也可以）直接领悟一个还没领悟的隐藏技能；奥多亚克达到 LV70 后，也用它解锁 LV75（500 个）、LV80（500 个）的等级上限。首次击败普通难度的奥多亚克得 40 个、困难难度得 80 个，日常挑战每次击败得 15 / 30 / 50 个（简单 / 普通 / 困难）。', none: '你还没有奥多亚克（奥多也算）。击败普通难度的BOSS「奥多亚克」可以得到LV10奥多。' },
    deathTok: { name: '死神代币', sid: null, sids: ['pluto'], kind: 'jade', cost: 1, d: '击败先驱之塔第 60 层的死神获得，一个账号最多 3 颗。1 颗可以让帕努托尔一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；先驱之塔的代币商店里，兑换「帕努托尔的精元」也要用到它。', none: '你还没有帕努托尔。在先驱之塔的代币商店里，用 3000 先驱代币 + 1 颗死神代币可以兑换「帕努托尔的精元」。' },
    // 各星球特产（2026-10-18）：和芙罗拉玉一样，100 个让该星球的普通野生精灵一系领悟一个隐藏技能；也用来解锁同属性精灵的等级上限
    kbDrop: { name: '不化水滴', sid: null, sids: ['pede', 'gorgon', 'siren'], kind: 'jade', cost: 100, gem: '水', sd: '坎伯兰星的特产。可以让坎伯兰星的普通野生精灵领悟隐藏技能，也能提高水系精灵的等级上限。', d: '坎伯兰星浅海里凝成的水滴，永远不会蒸发。100 个可以让一只坎克托斯、戈耳贡、塞壬一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；水系精灵达到 LV70 后，也可以用它解锁更高的等级上限。在坎伯兰星的野外场景里每天有机会捡到。', none: '你还没有坎克托斯、戈耳贡或塞壬（进化前的形态也算）。去坎伯兰星捕捉吧。' },
    ppAsh: { name: '火山灰烬', sid: null, sids: ['hephaestus', 'firemouse', 'turkey'], kind: 'jade', cost: 100, gem: '火', sd: '庞贝星的特产。可以让庞贝星的普通野生精灵领悟隐藏技能，也能提高火系精灵的等级上限。', d: '庞贝星火山喷出的灰烬，摸上去还是温热的。100 个可以让一只赫菲斯托、费尔茅斯、冲锋火鸡一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；火系精灵达到 LV70 后，也可以用它解锁更高的等级上限。在庞贝星的野外场景里每天有机会捡到。', none: '你还没有赫菲斯托、费尔茅斯或冲锋火鸡（进化前的形态也算）。去庞贝星捕捉吧。' },
    ltOrb: { name: '闪电球体', sid: null, sids: ['leigong', 'faraday', 'leibniz'], kind: 'jade', cost: 100, gem: '电', sd: '莱汀陨石带的特产。可以让陨石带的普通野生精灵领悟隐藏技能，也能提高电系精灵的等级上限。', d: '雷暴里凝成的一团电光，握在手里噼啪作响。100 个可以让一只雷公、法拉第一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；电系精灵达到 LV70 后，也可以用它解锁更高的等级上限。在莱汀陨石带的野外场景里每天有机会捡到。', none: '你还没有雷公或法拉第（进化前的形态也算）。去莱汀陨石带捕捉吧。' },
    whFrost: { name: '永久冻土', sid: null, sids: ['frost'], kind: 'jade', cost: 100, gem: '冰', sd: '白之星的特产。可以让白之星的普通野生精灵领悟隐藏技能，也能提高冰系精灵的等级上限。', d: '白之星冰原下挖出的冻土，一万年都不会化开。100 个可以让一只霜冻之冠一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能；冰系精灵达到 LV70 后，也可以用它解锁更高的等级上限。在白之星的野外场景里每天有机会捡到。', none: '你还没有霜冻之冠（进化前的形态也算）。去白之星的永冻冰原捕捉吧。' },
    formDev: { name: '形态切换装置', sid: null, kind: 'form', sd: '给一只精灵永久解锁一个可以切换的外观形态。', d: '黄石 · 冶炼坊用圣晶石和星砂合成的装置。用在一只精灵身上，给这只精灵永久解锁一个它已经长到过的更小形态的样子（比如让最终形态变回第一形态的样子）。解锁之后，在精灵资料的「外观形态」里，原本的形态和解锁过的形态之间随时免费切换。只改变外观，数值、技能都不变；每只精灵分开解锁。' },
    floraJade: { name: '芙罗拉玉', gem: '草', sd: '芙罗拉星的特产。可以让芙罗拉星的普通野生精灵领悟隐藏技能，也能提高草系精灵的等级上限。', sid: null, sids: ['mush', 'wind', 'kaleo'], kind: 'jade', cost: 100, d: '芙罗拉星深处凝成的绿色玉石。100 个可以让一只玛西露姆、六尾风王、卡莱奥丹一系（进化前的形态也可以）直接领悟一个还没领悟的隐藏技能，不用再满足战斗里的领悟条件。隐藏技能要到 LV' + HIDDEN_MIN_LV + ' 才能装备。瘴气驱逐战的全服奖励会发放；芙罗拉星的丛林、草甸里，每天也有机会捡到少量。', none: '你还没有玛西露姆、六尾风王或卡莱奥丹（进化前的形态也算）。去芙罗拉星的丛林、草甸捕捉吧。' }
  };
  USE_ITEMS.shipToken = { name: '飞船token', sid: null, sids: ['aegis'], kind: 'jade', cost: 100, sd: '飞船研发精灵的培养道具，可解锁隐藏技能与提高等级上限。', d: '100个可让董之盾或至高之盾领悟一个尚未领悟的隐藏技能；LV70后每次突破等级上限需要500个，LV80后另需圣杯。日常挑战的飞船精灵挑战掉落。', none: '你还没有至高之盾一系。完成明明教官的礼物可获得董之盾。' };
  USE_ITEMS.cooperStone = { name: '库珀石', sid: null, sids: ['cooper'], kind: 'jade', cost: 100, sd: '雪精怪一系的隐藏技能专属道具。等级上限突破使用永久冻土。', d: '100个可让雪精怪、库珀或库珀菲尔领悟一个尚未领悟的隐藏技能。在圣诞堆雪人活动面板用1个雪晶石兑换100个；等级上限突破使用永久冻土。', none: '先参加圣诞堆雪人，用雪晶石兑换并孵化雪精怪的精元。' };
  USE_ITEMS.gneiss = { name: '片麻岩', sid: null, sids: ['glen'], kind: 'jade', cost: 100, sd: '格伦一系的专属培养道具，用于隐藏技能与等级上限。', d: '格伦高地出产的片麻岩，岩层间映着细微的矿物光泽。100个可以让一只格伦或莫格伦领悟一个尚未领悟的隐藏技能；LV70后每次突破等级上限需要500个，LV80后还需要圣杯。在莫格伦处用1个高地的认可兑换5个。', none: '先在格伦高地兑换并孵化格伦的精元。' };
  USE_ITEMS.natRand = { name: '性格重组合剂', sid: null, kind: 'natRand', sd: '把一只精灵的性格随机换成另一种。', d: '把你的任意一只精灵的性格随机换成另一种性格（不会和原来的一样）。圣晶石召唤获得，也可在Threego的苏格兰杂货铺用10个圣诞铃铛兑换。' };   // 2026-11-01
  USE_ITEMS.fencArc = { name: '花剑圆弧', sid: null, sids: ['tiago'], kind: 'jade', cost: 100, sd: '蒂亚戈一系的专属道具。可以让尖盔虫、蒂亚戈领悟隐藏技能。', d: '剑尖划出的一道圆弧，凝成了实体。100 个可以让一只尖盔虫或蒂亚戈领悟一个还没领悟的隐藏技能。使用神秘精灵兑换券时一起获得。', none: '你还没有尖盔虫或蒂亚戈。用神秘精灵兑换券兑换吧。' };   // 2026-11-02
  USE_ITEMS.evilTouch = { name: '邪化之触', sid: null, sids: ['inkarm'], kind: 'jade', cost: 100, sd: '邪恶水臂一系的隐藏技能专属道具。等级上限突破使用地球元素。', d: '邪恶水臂一系的专属道具。100个领悟一个隐藏技能，召唤代币商店兑换。等级上限突破使用地球元素。' };
  USE_ITEMS.phLeaf = { name: '魔化之叶', sid: null, sids: ['phantom'], kind: 'jade', cost: 100, sd: '叶粒魔种一系的隐藏技能专属道具。等级上限突破使用地球元素。', d: '叶粒魔种一系的专属道具。100个领悟一个隐藏技能，召唤代币商店兑换。等级上限突破使用地球元素。' };
  USE_ITEMS.iceAncient = { name: '远古冰块', sid: null, sids: ['wild'], kind: 'jade', cost: 100, sd: '亚哆一系的专属道具。可以让亚哆领悟隐藏技能，也能提高亚哆的等级上限。', d: '从白之星冰层深处凿下来的冰块，冻着比冰更古老的东西。100 个可以让一只亚哆一系领悟一个隐藏技能；也用来提高亚哆一系的等级上限。击碎封着亚哆的冰块时获得 80～120 个，击败白之星的野生精灵有 10% 几率掉落 10～20 个。' };   // 2026-11-01
  USE_ITEMS.mmEye = { name: '雷明之眼', sid: null, sids: ['leiming'], kind: 'jade', cost: 100, sd: '雷明灯一系的专属道具。100 个可以让一只雷明灯一系领悟一个隐藏技能。', d: '明明代币抽奖从第 5 个奖池起，每逢 5 的倍数的奖池里有 50 个。100 个可以让一只雷明灯一系（进化前的形态也可以）领悟一个还没领悟的隐藏技能。' };
  USE_ITEMS.fireNote = { name: '烈火音符', sid: null, sids: ['clementi'], kind: 'jade', cost: 100, sd: '克莱一系的专属道具，可领悟隐藏技能和提高等级上限', d: '100 个可让一只克莱或克莱门蒂领悟一个隐藏技能；LV70 后用于突破等级上限，LV75 需500个、LV80 需500个，之后每2级需500个与1个圣杯；普通首通获得40个，日常挑战每次获得15 / 30个（简单 / 普通）', none: '首次击败普通难度的BOSS「克莱门蒂」可获得LV10克莱' };
  USE_ITEMS.crossEssence = { name: '十字精粹', sid: null, sids: ['barlow', 'bali'], kind: 'jade', cost: 100, sd: '巴洛、巴利两系的专属培养道具', d: '每100个解锁一个隐藏技能；LV75、LV80突破各需500个，之后每2级需500个与1个圣杯；击败海伦娜星圣诞城堡的野生精灵，每只掉落1–6个', none: '前往海伦娜星 · 圣诞城堡捕捉巴洛或稀有的巴利' };
  // 等级上限：喂经验最高到 LV70；用星球特产 / BOSS专属道具解锁到 75、80
  var CAP_STEPS = [{ lv: 75, jade: 500 }, { lv: 80, jade: 500 }];
  for (var cl = 82; cl <= 100; cl += 2) CAP_STEPS.push({ lv: cl, jade: 500, grail: 1 });   // 2026-11-01：80 级以后每 2 级突破一次，要 500 个对应道具和 1 个圣杯
  var GEM_OF = { 草: 'floraJade', 水: 'kbDrop', 火: 'ppAsh', 电: 'ltOrb', 冰: 'whFrost' };
  var CAP_SID = { aegis: 'shipToken', inkarm: 'earthShard', cooper: 'whFrost', glen: 'gneiss', bali: 'crossEssence', barlow: 'crossEssence', clementi: 'fireNote', tagore: 'tgPearl', barren: 'brTwig', odo: 'odoFin', wild: 'iceAncient', phantom: 'earthShard', tiago: 'earthShard', leaf: 'earthShard', squid: 'earthShard', shroom: 'earthShard', moon: 'earthShard', bone: 'earthShard' };
  function capGem(m) { if (CAP_SID[m.sid]) return CAP_SID[m.sid]; var t = SPMAP[m.sid] ? SPMAP[m.sid].types : []; for (var i = 0; i < t.length; i++) if (GEM_OF[t[i]]) return GEM_OF[t[i]]; return null; }
  function capNext(m) { var g = capGem(m); if (!g) return null; var c = ACC.capLv(m); for (var i = 0; i < CAP_STEPS.length; i++) if (CAP_STEPS[i].lv > c) return { lv: CAP_STEPS[i].lv, jade: CAP_STEPS[i].jade, grail: CAP_STEPS[i].grail || 0, k: g }; return null; }
  function formLabel(s, i) { var n = formRawName(s, i); return n ? n.replace('?', '') : s.name + '·' + stageLabel(s, i); }
  function natText(nat) { var n = NATURES[nat]; return n ? BASE_NAME[n[0]] + ' +10%，' + BASE_NAME[n[1]] + ' −10%' : '各项能力无修正'; }
  function itemFits(k, m) { var it = USE_ITEMS[k]; return !!(it && m && (it.sids ? it.sids.indexOf(m.sid) >= 0 : !it.sid || it.sid === m.sid)); }
  function jadeMoves(m) { var have = m.hl || []; return SPMAP[m.sid].hidden.filter(function (n) { return have.indexOf(n) < 0; }); }
  function formOpts(m) {
    if (m.sid === 'aegis' || m.sid === 'pluto') ACC.shownStage(m);
    var s = SPMAP[m.sid], nat = ACC.stageOf(s, m.lv), fu = Array.isArray(m.fu) ? m.fu : [], out = [];
    for (var i = 0; i < nat; i++) if (fu.indexOf(i) < 0) out.push({ i: i, n: formLabel(s, i) });
    return out;
  }
  function evRoom(m) { return Math.max(0, EV_TOTAL - ACC.evSum(m) - (m.evFree || 0)); }
  function items(a) { if (!a.items || typeof a.items !== 'object') a.items = {}; return a.items; }
  function no(err) { return { ok: false, err: err }; }
  function int(v) { return typeof v === 'number' && isFinite(v) && v === Math.floor(v) ? v : NaN; }
  function monOf(a, args) { return ACC.mon(a, int(args.u)); }
  // 把精灵道具用在 m 身上；nat 是性格药剂要改成的性格（隐藏技能道具时是技能名、形态装置时是形态序号）。返回 { ok, msg, g（加经验的结果） }
  function applyMonItem(a, k, m, nat, rand) {
    var it = USE_ITEMS[k], I = items(a);
    if (!it || !(I[k] > 0)) return no('没有这个道具了。');
    if (!itemFits(k, m)) return no('先选一只' + (it.sids ? it.sids.map(function (x) { return SPMAP[x].name; }).join('、') : it.sid ? SPMAP[it.sid].name : '精灵') + '。');
    var name = ACC.form(m).name;
    if (it.kind === 'nameTag') {
      if (m.renameUnlocked) return no('这只精灵已经解锁免费改名，无需再使用命名牌。');
      m.renameUnlocked = true; I[k]--;
      return { ok: true, msg: name + ' 已永久解锁免费改名，请在基础信息中点击名字旁的小羽毛改名。' };
    }
    if (it.kind === 'jade') {
      if (I[k] < it.cost) return no(it.name + '不够：需要 ' + it.cost + ' 个，你现在有 ' + I[k] + ' 个。');
      var left = jadeMoves(m); if (!left.length) return no(name + ' 已经领悟了全部隐藏技能。');
      if (left.indexOf(nat) < 0) nat = left[0];
      if (!Array.isArray(m.hl)) m.hl = []; m.hl.push(nat);
      I[k] -= it.cost;
      return { ok: true, msg: name + '领悟了隐藏技能「' + nat + '」！' + 'LV' + HIDDEN_MIN_LV + ' 以上的就能在精灵资料的技能栏里装备。' };
    }
    if (it.kind === 'form') {
      var fo = formOpts(m), v = parseInt(nat, 10);
      if (!fo.length) return no(name + ' 没有可以解锁的形态了（要先进化过，已经解锁的不用再解锁）。');
      if (!fo.some(function (x) { return x.i === v; })) v = fo[0].i;
      if (!Array.isArray(m.fu)) m.fu = []; m.fu.push(v); m.fs = v;
      I[k]--;
      return { ok: true, msg: '这只' + SPMAP[m.sid].name + '永久解锁了「' + formLabel(SPMAP[m.sid], v) + '」的样子，已经换上。以后在精灵资料的「外观形态」里随时免费切换。' };
    }
    if (it.kind === 'natRand') {   // 性格重组合剂：随机换成另一种性格
      var old0 = m.nat, L0 = ACC.NAT_KEYS.filter(function (x) { return x !== m.nat; }); m.nat = L0[Math.floor(rand() * L0.length)]; I[k]--;
      return { ok: true, msg: name + ' 的性格从「' + old0 + '」变成了「' + m.nat + '」（' + natText(m.nat) + '）。' };
    }
    if (it.kind === 'nat') {
      if (!nat || !(nat in NATURES)) return no('先选一个性格。');
      if (nat === m.nat) return no('它已经是「' + nat + '」性格了，换一个吧。');
      var old = m.nat; m.nat = nat; I[k]--;
      return { ok: true, msg: name + ' 的性格从「' + old + '」变成了「' + nat + '」（' + natText(nat) + '）。' };
    }
    if (it.kind === 'iv' || it.kind === 'iv2') {
      var o = ACC.ivOf(m), n = ACC.randIv(rand);
      if (it.kind === 'iv2') { var n2 = ACC.randIv(rand); ACC.STAT_KEYS.forEach(function (x) { n[x] = Math.max(n[x], n2[x]); }); }   // 专属药剂：每项掷两次取高
      m.iv = n; I[k]--;
      return { ok: true, msg: name + ' 的天赋重组了：' + ACC.STAT_KEYS.map(function (x) { return BASE_NAME[x] + ' ' + (o ? o[x] + '→' : '') + n[x]; }).join('，') + '。' };
    }
    if (it.kind === 'exp') {
      var g = ACC.gainExp(a, m, m.lv * it.rate);
      if (!g) return no('这只已经满级了，吃不下了。');
      I[k]--;
      return { ok: true, g: g };
    }
    if (it.kind === 'evreset') {
      var back = ACC.evSum(m);
      if (!back) return no('这只还没有分配过学习力。');
      m.evFree = (m.evFree || 0) + back; m.ev = {}; I[k]--;
      return { ok: true, msg: name + ' 已分配的 ' + back + ' 点学习力全部退回，现在有 ' + m.evFree + ' 点可分配学习力，在精灵资料的「学习力」一栏重新分配。' };
    }
    var amt = it.amt || 100, add = Math.min(amt, evRoom(m));
    if (!add) return no('这只的学习力已经到上限了。');
    m.evFree = (m.evFree || 0) + add; I[k]--;
    return { ok: true, msg: name + ' 获得了 ' + add + ' 点可分配学习力' + (add < amt ? '（已到 ' + EV_TOTAL + ' 上限）' : '') + '，在精灵资料的「学习力」一栏分配。' };
  }

  // 批量使用按次数计；隐藏技能每次消耗 cost 个，其余每次消耗 1 个。
  var MON_ITEM_BATCH_MAX = 999;
  function akaRefitUnits(a) {
    return a.mons.filter(function (m) { return m.sid === 'aka'; }).map(function (m) {
      var busy = inHome(a, m.u) || inFarm(a, m.u) || inNursery(a, m.u) || inForge(a, m.u) ||
        !!(a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(m.u) >= 0);
      return { mon:m, reason:m.lv < AKA_REFIT_LEVEL ? '需要达到 LV' + AKA_REFIT_LEVEL : busy ? '请先召回正在设施中的阿卡' : '' };
    });
  }
  TX.add('portCumberGift', function (a, args, env) {
    if (!a.introDone || !ACC.done(a, 'board')) return no('登上荆楚号后，到鄂州港找 Cumber。');
    if (a.portCumberGift) return no('已经收过 Cumber 的新年礼物了。');
    var gift = ACC.giveMon(a, 'aka', 10, env);
    a.portCumberGift = true;
    a.akaReceived = Math.max(a.akaReceived || 0, 1);
    ACC.seeMon(a, 'aka', 10);
    return { ok:true, u:gift.m.u, added:gift.added };
  });
  TX.add('portCumberIntro', function (a) {
    if (!a.introDone || !ACC.done(a, 'board') || !a.portCumberGift) return no('先收下 Cumber 的新年礼物。');
    a.portCumberReady = true;
    return { ok:true };
  });
  TX.add('akaChamber', function (a, args) {
    if (!a.introDone || !ACC.done(a, 'board')) return no('登上荆楚号后，可在学院部使用精灵改装仓。');
    var branch = Object.prototype.hasOwnProperty.call(AKA_REFIT, args.sid) && AKA_REFIT[args.sid];
    if (args.a !== 'refit' || !branch) return no('请选择改装分支。');
    var row = akaRefitUnits(a).find(function (x) { return x.mon.u === args.u; });
    if (!row || row.reason) return no(row ? row.reason : '请先选择一只阿卡。');
    var I = items(a);
    if (!(I[branch.mat] >= AKA_REFIT_COST)) return no('需要 ' + AKA_REFIT_COST + ' 个' + USE_ITEMS[branch.mat].name + '。');
    I[branch.mat] -= AKA_REFIT_COST;
    var m = row.mon;
    m.sid = args.sid; m.lv = 1; m.exp = ACC.expAt(1);
    m.moves = ACC.defaultMoves(m.sid, 1, []); m.hl = [];
    delete m.fs; delete m.fu; delete m.lvCap;
    ACC.markForm(a, m.sid, 0); ACC.seeMon(a, m.sid, 1);
    return { ok:true, u:m.u, sid:m.sid };
  });
  TX.add('akaFortuneCollect', function (a, args, env) {
    var r = env.fetch && env.fetch('akaFortune');
    if (!r) return { ok:true, unchanged:true };
    a.energy = (a.energy || 0) + r.energy;
    a.exp = (a.exp || 0) + r.exp;
    a.akaFortuneDay = r.day;
    delete a.akaFortunePending;
    return { ok:true, energy:r.energy, exp:r.exp };
  });
  function expItemPreview(m, it, count) {
    var exp = m.exp, lv = m.lv, cap = ACC.expAt(ACC.capLv(m)), n = 0;
    while (n < count && exp < cap) { exp = Math.min(cap, exp + lv * it.rate); lv = ACC.lvOf(exp); n++; }
    return { n: n, exp: exp - m.exp, lv: lv };
  }
  function monItemMax(a, k, m) {
    var it = USE_ITEMS[k], stock = Math.max(0, Math.floor(((a.items || {})[k]) || 0));
    if (!it || !itemFits(k, m) || !stock) return 0;
    var max = Math.min(MON_ITEM_BATCH_MAX, Math.floor(stock / (it.kind === 'jade' ? it.cost : 1)));
    if (it.kind === 'jade') return Math.min(max, jadeMoves(m).length);
    if (it.kind === 'form') return Math.min(max, formOpts(m).length);
    if (it.kind === 'exp') return expItemPreview(m, it, max).n;
    if (it.kind === 'ev') return Math.min(max, Math.ceil(evRoom(m) / (it.amt || 100)));
    if (it.kind === 'nameTag') return m.renameUnlocked ? 0 : Math.min(max, 1);
    if (it.kind === 'evreset') return ACC.evSum(m) ? Math.min(max, 1) : 0;
    if (it.kind === 'nat') return Math.min(max, 1);
    return max;
  }
  function monItemPreview(a, k, m, count) {
    var it = USE_ITEMS[k], max = monItemMax(a, k, m), n = max ? Math.max(1, Math.min(max, int(count) || 1)) : 0;
    var out = { max: max, n: n, cost: n * (it && it.kind === 'jade' ? it.cost : 1), exp: 0, ev: 0, lv: m ? m.lv : 0 };
    if (n && it.kind === 'exp') { var p = expItemPreview(m, it, n); out.exp = p.exp; out.lv = p.lv; }
    if (n && it.kind === 'ev') out.ev = Math.min(evRoom(m), n * (it.amt || 100));
    return out;
  }
  function useMonItems(a, args, env) {
    var m = monOf(a, args); if (!m) return no('找不到这只精灵');
    var k = String(args.k || ''), it = USE_ITEMS[k], n = args.n === undefined ? 1 : int(args.n), nat = args.nat == null ? null : String(args.nat);
    if (!(n >= 1 && n <= MON_ITEM_BATCH_MAX)) return no('使用次数应为1–' + MON_ITEM_BATCH_MAX + '的整数');
    if (n === 1) { var one = applyMonItem(a, k, m, nat, env.rand); if (one.ok) { one.n = 1; one.cost = it.kind === 'jade' ? it.cost : 1; } return one; }
    if (n > monItemMax(a, k, m)) return no('库存不足或超过了这只精灵当前可使用的次数');
    var result, gain = null, messages = [], evBefore = m.evFree || 0;
    for (var i = 0; i < n; i++) {
      result = applyMonItem(a, k, m, i ? null : nat, env.rand);
      if (!result.ok) throw new Error('批量道具预检与结算不一致');
      if (result.msg) messages.push(result.msg);
      if (result.g) {
        if (!gain) gain = result.g;
        else { var g = result.g; gain.amt += g.amt; gain.lv1 = g.lv1; gain.st1 = g.st1; gain.name1 = g.name1; ['learned', 'equipped', 'hid'].forEach(function (field) { g[field].forEach(function (name) { if (gain[field].indexOf(name) < 0) gain[field].push(name); }); }); }
      }
    }
    var cost = n * (it.kind === 'jade' ? it.cost : 1), msg = '使用了' + it.name + ' ×' + cost + '。';
    if (it.kind === 'jade' || it.kind === 'form') msg += messages.join('\n');
    else if (it.kind === 'ev') msg += ACC.form(m).name + ' 共获得了 ' + ((m.evFree || 0) - evBefore) + ' 点可分配学习力。';
    else if (!gain) msg += '保留最后一个的随机结果。' + result.msg;
    return { ok: true, n: n, cost: cost, msg: msg, g: gain || undefined };
  }

  /* ---------- 交易：改精灵数值的操作 ---------- */
  // 从经验背包给精灵喂经验：{ u, amt }
  TX.add('feed', function (a, args, env) {
    var m = monOf(a, args), amt = int(args.amt);
    if (!m) return no('找不到这只精灵');
    if (!(a.exp > 0)) return no('经验背包里没有经验了。');
    if (!(amt > 0)) return no('请输入要分配的经验数量。');
    if (amt > a.exp) return no('经验不足：经验背包里只有 ' + Math.floor(a.exp) + ' 点。');
    var g = ACC.gainExp(a, m, amt, true);
    return { ok: true, g: g };
  });
  // 分配学习力：{ u, k, d }（已分配的不能退回）
  TX.add('ev', function (a, args, env) {
    var m = monOf(a, args), k = String(args.k || ''), d = int(args.d);
    if (!m || ACC.STAT_KEYS.indexOf(k) < 0 || !(d > 0)) return no('分配不了');
    if (!m.ev || typeof m.ev !== 'object') m.ev = {};
    var ev = m.ev[k] || 0, free = m.evFree || 0;
    d = Math.min(d, free, EV_MAX - ev, EV_TOTAL - ACC.evSum(m));
    if (!(d > 0)) return no('没有可以分配的学习力了');
    m.ev[k] = ev + d; m.evFree = free - d;
    return { ok: true, d: d };
  });
  // 六项学习力一次确认，全部校验通过后才扣除，避免部分保存。
  TX.add('evBatch', function (a, args) {
    var m = monOf(a, args), values = args.values;
    if (!m || !values || typeof values !== 'object' || Array.isArray(values)) return no('分配不了');
    if (Object.keys(values).some(function (k) { return ACC.STAT_KEYS.indexOf(k) < 0; })) return no('没有这项能力');
    var sum = 0, plan = {};
    for (var i = 0; i < ACC.STAT_KEYS.length; i++) {
      var k = ACC.STAT_KEYS[i], n = Object.prototype.hasOwnProperty.call(values, k) ? int(values[k]) : 0;
      if (!(n >= 0) || n > EV_MAX - ((m.ev && m.ev[k]) || 0)) return no('单项学习力超出上限');
      plan[k] = n; sum += n;
    }
    if (!(sum > 0) || sum > (m.evFree || 0) || sum > EV_TOTAL - ACC.evSum(m)) return no('可分配学习力不足或总量超出上限，请重新调整');
    if (!m.ev) m.ev = {};
    ACC.STAT_KEYS.forEach(function (k) { if (plan[k]) m.ev[k] = (m.ev[k] || 0) + plan[k]; }); m.evFree -= sum;
    return { ok: true, d: sum };
  });
  // 用星球特产 / 专属道具提高等级上限：{ u }
  TX.add('lvcap', function (a, args, env) {
    var m = monOf(a, args); if (!m) return no('找不到这只精灵');
    var nx = capNext(m); if (!nx || !(m.lv >= ACC.BASE_CAP)) return no('现在还不能提高等级上限');
    var I = items(a); if ((I[nx.k] || 0) < nx.jade) return no('道具不够：需要 ' + nx.jade + ' 个。');
    if (nx.grail && (I.grail || 0) < nx.grail) return no('还需要 ' + nx.grail + ' 个圣杯。');
    I[nx.k] -= nx.jade; if (nx.grail) I.grail -= nx.grail; m.lvCap = nx.lv;
    return { ok: true, lv: nx.lv };
  });
  // 用精灵道具：{ u, k, nat, n }；旧客户端省略 n 时仍使用一次。
  TX.add('mitem', useMonItems);

  /* ---------- 温泉：在温泉页面里「开始泡温泉」之后，浏览器每 20 秒报一次，服务器按经过的时间给精灵加经验 ----------
   * a.spa.run = { t0 开始时间, last 上次结算, c: { 编号: 不满 1 点的零头 } }。两次结算隔太久（超过 SPA_GAP：电脑睡眠、断网）这一段不算 */
  var SPA_BASE = 2, SPA_GAP = 45000;
  function spaRec(a) { if (!a.spa || !Array.isArray(a.spa.u)) a.spa = { u: [], got: {} }; if (!a.spa.got) a.spa.got = {}; return a.spa; }
  function spaN(a) { return SPA_BASE + Math.min(TX.D.SPA_EXTRA_MAX, (a.spa && a.spa.extra) || 0); }
  function inHome(a, u) { return !!(a.home && Array.isArray(a.home.mons) && a.home.mons.some(function (x) { return (typeof x === 'number' ? x : x && x.u) === u; })); }
  function spaMons(a) { var S = spaRec(a), seen = {}; return S.u.slice(0, spaN(a)).map(function (u) { if (u == null || seen[u] || inHome(a, u) || inFarm(a, u) || inNursery(a, u) || inForge(a, u)) return null; seen[u] = 1; return ACC.mon(a, u); }).filter(Boolean); }
  function spaRate(a, m, now) { return (120 + m.lv * 24) * 4 * (a.spa && a.spa.juice > now ? 2 : 1); }
  function spaSettle(a, now) {
    var S = spaRec(a), R = S.run, out = { gains: [], total: 0, ms: 0 };
    if (!R) return out;
    var dt = now - R.last; R.last = now;
    if (dt <= 0 || dt > SPA_GAP) return out;
    S.ms = (S.ms || 0) + dt; out.ms = dt;
    if (!R.c) R.c = {};
    spaMons(a).forEach(function (m) {
      if (m.lv >= ACC.capLv(m)) return;
      var c = (R.c[m.u] || 0) + spaRate(a, m, now) * dt / 3600000, n = Math.floor(c); R.c[m.u] = c - n;
      if (n <= 0) return;
      var g = ACC.gainExp(a, m, n); if (!g) return;
      S.got[m.u] = (S.got[m.u] || 0) + g.amt; out.total += g.amt; out.gains.push(g);
    });
    return out;
  }
  // { a: 'start' | 'tick' | 'end' }
  TX.add('spaRun', function (a, args, env) {
    var S = spaRec(a), act = String(args.a || '');
    if (act === 'start') {
      if (!spaMons(a).length) return no('先放一只精灵进温泉吧。');
      S.run = { t0: env.now, last: env.now, c: {} };
      return { ok: true };
    }
    if (!S.run) return act === 'end' ? { ok: true, gains: [], total: 0 } : no('还没开始泡温泉');
    var r = spaSettle(a, env.now); r.ok = true;
    if (act === 'end') delete S.run;
    return r;
  });

  /* ---------- 基地展示：展示中的精灵按时间涨经验（每只每小时 30 + 等级 × 6，最多算 24 小时） ---------- */
  var HOME_BASE = 3, HOME_CAP_H = 24;
  var HOME_DEVICE_REMOVED_AT = Date.UTC(2026, 11, 9, 5, 12), DAY_MS = 24 * 3600 * 1000;
  function homeRec(a) {
    if (!a.home) a.home = { name: '陆羽茶室', mons: [] };
    if (!Array.isArray(a.home.mons)) a.home.mons = [];
    return a.home;
  }
  function homeMax(a) { return HOME_BASE + Math.min(4, (a.home && a.home.cap) || 0); }
  // 旧存档按原有顺序补槽位；显式槽位优先，空位不会因收回其他精灵而移动。
  function homeSlots(a) {
    var slots = Array(homeMax(a)).fill(null), pending = [], H = a.home || {};
    (H.mons || []).forEach(function (x) {
      if (!x || !ACC.mon(a, x.u)) return;
      if (Number.isInteger(x.slot) && x.slot >= 0 && x.slot < slots.length && !slots[x.slot]) slots[x.slot] = x;
      else pending.push(x);
    });
    pending.forEach(function (x) { var i = slots.indexOf(null); if (i >= 0) slots[i] = x; });
    return slots;
  }
  function keepHomeSlots(a) { homeSlots(a).forEach(function (x, i) { if (x) x.slot = i; }); }
  function homeRate(m) { return 30 + m.lv * 6; }
  function homeMins(x, now) { return Math.max(0, Math.min(HOME_CAP_H * 60, Math.floor((now - x.t) / 60000))); }
  /* ---------- 去好友基地偷经验（2026-11-03） ----------
   * 好友基地里训练满 1 小时的精灵，每人每轮可以偷一次：偷走它现存经验的 10%，进偷的人的经验背包。
   * 被偷走的记在主人那边的 x.st（这一轮一直扣着，经验最多累计 24 小时，所以收获前补不回来），x.sb 是这一轮偷过的人；收获、收回后清零。
   * 一只精灵这一轮最多被偷走一半（按它现在累计的经验算）；每人每天最多偷 30000（a.stealD = { d: 北京日期, n: 今天偷了多少 }）。 */
  var STEAL_PCT = 0.1, STEAL_HALF = 0.5, STEAL_DAY = 30000, STEAL_MIN = 60;
  function homeWatch(a) {
    return (a.home && a.home.mons || []).reduce(function (level, x) {
      return Math.max(level, LIFE.level(x && Array.isArray(a.mons) && ACC.mon(a, typeof x === 'number' ? x : x.u), 'watch'));
    }, 0);
  }
  function homeBonus(x, minutes, level) { return (x.watchWork || 0) + Math.max(0, minutes - (x.watchMin || 0)) * (level || 0); }
  function homeWatchChange(a, previous, now) {
    if (homeWatch(a) === previous) return;
    a.home.mons.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      var minutes = homeMins(x, now);
      x.watchWork = homeBonus(x, minutes, previous); x.watchMin = minutes;
    });
  }
  function homeGross(x, mo, now, level) {
    var min = homeMins(x, now);
    return Math.floor((min * 10 + homeBonus(x, min, level)) * homeRate(mo) / 600);
  }
  function homeNet(x, mo, now, level) { return Math.max(0, homeGross(x, mo, now, level) - (x.st | 0)); }
  // 旧存档只结清下线前已经到期的整天经验。剩余展示时间继续留在当前这一轮。
  function retireHomeDevice(a, now) {
    var changed = !!(a.items && Object.prototype.hasOwnProperty.call(a.items, 'auto'));
    if (changed) delete a.items.auto;
    var mons = a.home && a.home.mons;
    if (!Array.isArray(mons)) return changed;
    var cutoff = Math.min(now, HOME_DEVICE_REMOVED_AT), watch = homeWatch(a);
    mons.forEach(function (x) {
      if (!x || !Object.prototype.hasOwnProperty.call(x, 'auto')) return;
      var left = x.auto && Math.min(7, x.auto.left | 0), m = Array.isArray(a.mons) && ACC.mon(a, x.u);
      if (m && Number.isFinite(m.exp) && Number.isFinite(x.t)) {
        while (left > 0 && x.t + DAY_MS <= cutoff) {
          ACC.migrateExp(a);
          if (!Array.isArray(m.moves)) m.moves = [];
          ACC.gainExp(a, m, homeNet(x, m, x.t + DAY_MS, watch));
          x.t += DAY_MS; left--;
          delete x.st; delete x.sb; delete x.watchWork; delete x.watchMin;
        }
      }
      delete x.auto; changed = true;
    });
    return changed;
  }
  function homeReap(a, x, now) {
    var m = ACC.mon(a, x.u), min = homeMins(x, now), amt = homeNet(x, m, now, homeWatch(a));
    x.t = now; delete x.st; delete x.sb; delete x.watchWork; delete x.watchMin;
    return { u:x.u, min:min, g:ACC.gainExp(a, m, amt), daily:typeof QST !== 'undefined' ? QST.hit(a, 'home', 1, now) : [] };
  }
  function stealLeft(a, now) { var S = a && a.stealD; return Math.max(0, STEAL_DAY - (S && S.d === TX.bjDay(now) ? S.n | 0 : 0)); }
  // 现在 thief 能从这只精灵身上偷多少：{ n, why }（n = 0 时 why 说明原因）
  function stealView(x, mo, thief, cap, now, level) {
    if (!x || !mo) return { n: 0, why: 'gone' };
    if (homeMins(x, now) < STEAL_MIN) return { n: 0, why: 'young' };
    if (Array.isArray(x.sb) && x.sb.indexOf(thief) >= 0) return { n: 0, why: 'done' };
    var g = homeGross(x, mo, now, level), st = x.st | 0, room = Math.floor(g * STEAL_HALF) - st;
    if (room <= 0) return { n: 0, why: 'half' };
    if (!(cap > 0)) return { n: 0, why: 'cap' };
    var n = Math.min(Math.floor((g - st) * STEAL_PCT), room, cap);
    return n > 0 ? { n: n } : { n: 0, why: 'half' };
  }
  var STEAL_WHY = { young: '训练满 1 小时才能偷', done: '这一轮你已经偷过它了，等主人收获以后再来吧', half: '这只精灵已经被偷走一半了，手下留情吧', cap: '今天偷的经验已经到 ' + STEAL_DAY + ' 的上限了' };
  // 服务器在主人的存档上调用（server/steal.js）：扣下被偷的经验，返回 { n, sid, lv } 或 { err }
  function stealFrom(oa, u, thief, cap, now) {
    var H = oa && oa.home, x = null;
    if (H && Array.isArray(H.mons)) H.mons.forEach(function (y) { if (y && typeof y === 'object' && y.u === u) x = y; });
    var mo = x && ACC.mon(oa, u); if (!mo) return { err: '这只精灵已经不在基地里了' };
    var r = stealView(x, mo, thief, cap, now, homeWatch(oa)); if (!r.n) return { err: STEAL_WHY[r.why] || '偷不了' };
    x.st = (x.st | 0) + r.n; x.sb = (Array.isArray(x.sb) ? x.sb : []).concat([thief]).slice(-100);
    return { n: r.n, sid: mo.sid, lv: mo.lv };
  }
  // 偷的人这边：{ owner, u }；被偷的那边由服务器改（env.fetch('steal')），这里只把经验放进经验背包、记今天偷了多少
  TX.add('homeSteal', function (a, args, env) {
    var cap = stealLeft(a, env.now); if (cap <= 0) return no(STEAL_WHY.cap);
    var r = env.fetch ? env.fetch('steal', { owner: String(args.owner || ''), u: int(args.u), cap: cap }) : null;
    if (!r) return no('要联网登录以后，才能去好友的基地偷经验');
    if (r.err) return no(r.err);
    var n = Math.max(0, Math.min(cap, r.n | 0)), d = TX.bjDay(env.now), S = a.stealD && a.stealD.d === d ? a.stealD : { d: d, n: 0 };
    S.n = (S.n | 0) + n; a.stealD = S; a.exp = (a.exp || 0) + n;
    return { ok: true, n: n, left: STEAL_DAY - S.n };
  });
  // { a: 'put' | 'in' | 'out' | 'reap' | 'reapAll', u }
  TX.add('home', function (a, args, env) {
    var H = homeRec(a), act = String(args.a || ''), u = int(args.u);
    H.mons = H.mons.map(function (x) { return typeof x === 'number' ? { u: x, t: env.now } : x; }).filter(function (x) { return x && ACC.mon(a, x.u); });
    var i = -1; H.mons.forEach(function (x, k) { if (x.u === u) i = k; });
    if (act === 'put') {
      var slot = int(args.slot), slots = homeSlots(a), chosen = ACC.mon(a, u);
      if (!(slot >= 0 && slot < slots.length)) return no('没有这个展示槽位');
      if (!chosen) return no('找不到这只精灵');
      var previous = slots[slot];
      if (args.from !== (previous ? previous.u : null)) return no('槽位中的精灵已变化，请重新选择。');
      if (i >= 0) return no('它已经在基地里展示了');
      if (inFarm(a, u)) return no('它正在种植园展示，请先从种植园收回。');
      if (inNursery(a, u)) return no('它正在保育仓工作。');
      if (inForge(a, u)) return no('它正在冶炼房工作。');
      if (a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(u) >= 0) return no('它正在泡温泉，先从温泉里带出来吧。');
      // 所有条件检查后，在同一笔交易中结算并替换，防止两次点击重复收获。
      keepHomeSlots(a);
      var removed = previous ? TX.run(a, 'home', { a: 'out', u: previous.u }, env) : null;
      var watch = homeWatch(a);
      H.mons.push({ u: u, t: env.now, slot: slot });
      homeWatchChange(a, watch, env.now);
      return { ok: true, slot: slot, u: u, previous: previous ? previous.u : null, g: removed && removed.g, min: removed ? removed.min : 0 };
    }
    if (act === 'in') {
      var m = ACC.mon(a, u); if (!m) return no('找不到这只精灵');
      if (i >= 0) return no('它已经在茶室里了');
      if (H.mons.length >= homeMax(a)) return no('茶室已经满了');
      if (inFarm(a, u)) return no('它正在种植园展示，请先从种植园收回。');
      if (inNursery(a, u)) return no('它正在保育仓工作。');
      if (inForge(a, u)) return no('它正在冶炼房工作。');
      if (a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(u) >= 0) return no('它正在泡温泉，先从温泉里带出来吧。');
      keepHomeSlots(a);
      var oldWatch = homeWatch(a);
      H.mons.push({ u: u, t: env.now, slot: homeSlots(a).indexOf(null) });
      homeWatchChange(a, oldWatch, env.now);
      return { ok: true };
    }
    if (act === 'out') {
      if (i < 0) return no('它不在茶室里');
      var oldLevel = homeWatch(a);
      var x = H.mons[i], mo = ACC.mon(a, x.u), min = homeMins(x, env.now), amt = homeNet(x, mo, env.now, oldLevel);
      keepHomeSlots(a);
      H.mons.splice(i, 1);
      homeWatchChange(a, oldLevel, env.now);
      var dh = min >= 60 && typeof QST !== 'undefined' ? QST.hit(a, 'home', 1, env.now) : [];   // 每日任务（js/engine/quest.js）
      return { ok: true, min: min, g: amt > 0 ? ACC.gainExp(a, mo, amt) : null, daily: dh };
    }
    if (act === 'reap') {   // 2026-11-03：训练满 1 小时就能点气泡收获经验，精灵留在原地重新开始计时（经验照旧最多算 24 小时）
      if (i < 0) return no('它不在茶室里');
      var rx = H.mons[i];
      if (homeMins(rx, env.now) < 60) return no('训练满 1 小时才能收获');
      return Object.assign({ ok:true }, homeReap(a, rx, env.now));
    }
    if (act === 'reapAll') {
      var ready = H.mons.filter(function (x) { return homeMins(x, env.now) >= 60; });
      if (!ready.length) return no('还没有精灵可以收获经验。');
      return { ok:true, list:ready.map(function (x) { return homeReap(a, x, env.now); }) };
    }
    return no('不支持的操作');
  });

  /* ---------- 放生（2026-11-01）：经验只看等级，放生点数只看稀有度 ----------
   * 稀有度按获得途径定：野外常见 / 少见（包括只在某个场景出现的）= 常见（2026-11-01 普通、少见合并）；野外标了 rare、奇声号角、神秘精灵 = 稀有；精元孵化（奥多亚克除外）、冰块里的亚哆 = 珍贵
   * 拿不到第二只的精灵（剧情 / 奖励送的）不能放生；开局选的主宠（那个种类里最早获得的一只）不能放生；在配队里的要先移出配队 */
  var REL_TIER = [{ n: '常见', pt: 2 }, { n: '稀有', pt: 10 }, { n: '珍贵', pt: 30 }], REL_SHINY = 3, REL_MAX = 60;
  function relTier(sid) {
    if (sid === 'wild' || sid === 'cooper') return 2;
    if (sid === 'odo') return -1;   // 2026-11-01：奥多亚克只能获得一只，不能放生
    for (var hk in HATCH) if (HATCH[hk].sid === sid && HATCH[hk].sum !== 'rare') return 2;
    var t = -1, pools = typeof WILD_POOLS !== 'undefined' ? WILD_POOLS : {}, scene = typeof WILD_SCENE !== 'undefined' ? WILD_SCENE : {};
    Object.keys(pools).forEach(function (k) { pools[k].forEach(function (w) { if (w.sid === sid) t = Math.max(t, w.rare ? 1 : 0); }); });
    Object.keys(scene).forEach(function (k) { scene[k].forEach(function (w) { if (w.sid === sid) t = Math.max(t, 0); }); });
    if (typeof PVE !== 'undefined' && ((PVE.HORN && PVE.HORN.sid === sid) || (PVE.MYSTERY && PVE.MYSTERY.sid === sid))) t = Math.max(t, 1);
    return t;   // -1：只能拥有一只
  }
  function relExp(lv) { return Math.max(20, Math.floor(ACC.expAt(lv) * 0.1)); }
  function relPt(m) { var t = relTier(m.sid); return t < 0 ? 0 : REL_TIER[t].pt * (m.shiny ? REL_SHINY : 1); }
  function starterU(a) { var u = null; (a.mons || []).forEach(function (m) { if (m.sid === a.starter && (u == null || m.u < u)) u = m.u; }); return u; }
  function relBlock(a, m) {   // 不能放生的原因；能放生返回 ''
    if (!m || !SPMAP[m.sid] || SPMAP[m.sid].nodex || m.sid === 'dummy') return '不能放生';
    if (m.u === starterU(a)) return '主宠';
    if (relTier(m.sid) < 0) return '只能拥有一只';
    if ((a.teams || []).some(function (t) { return t && t.indexOf(m.u) >= 0; })) return '在配队里';
    return '';
  }
  // { us: [编号, ...] }
  TX.add('release', function (a, args, env) {
    var us = Array.isArray(args.us) ? args.us.map(int).filter(function (u, i, L) { return L.indexOf(u) === i; }) : [];
    if (!us.length) return no('还没有选要放生的精灵');
    if (us.length > REL_MAX) return no('一次最多放生 ' + REL_MAX + ' 只');
    var ms = us.map(function (u) { return ACC.mon(a, u); });
    for (var i = 0; i < ms.length; i++) { if (!ms[i]) return no('找不到这只精灵'); var why = relBlock(a, ms[i]); if (why) return no('有精灵不能放生（' + why + '）'); }
    var exp = 0, pt = 0;
    ms.forEach(function (m) { exp += relExp(m.lv); pt += relPt(m); });
    farmCare(a, env.now);
    if (us.some(function (u) { return inHome(a, u); })) TX.run(a, 'home', { a:'settle' }, env);
    var watchBefore = homeWatch(a);
    if (a.nursery && us.indexOf(a.nursery.keeper) >= 0) nurseryAssign(a, null, env.now);
    if (a.forge && us.indexOf(a.forge.staff) >= 0) forgeAssign(a, null, env.now);
    a.mons = a.mons.filter(function (m) { return us.indexOf(m.u) < 0; });
    if (a.home && Array.isArray(a.home.mons)) a.home.mons = a.home.mons.filter(function (x) { return us.indexOf(typeof x === 'number' ? x : x && x.u) < 0; });
    homeWatchChange(a, watchBefore, env.now);
    if (a.farm && a.farm.assist) {
      var assist = a.farm.assist;
      us.forEach(function (u) {
        delete assist.charge[u];
        FARM_JOBS.forEach(function (job) { if (job !== 'water' && assist[job] && assist[job].u === u) delete assist[job]; });
      });
      if (us.indexOf(assist.u) >= 0) assist.u = null;
    }
    if (a.spa && Array.isArray(a.spa.u)) a.spa.u = a.spa.u.map(function (u) { return us.indexOf(u) >= 0 ? null : u; });
    a.exp = (a.exp || 0) + exp; var I = items(a); I.relPt = (I.relPt || 0) + pt;
    return { ok: true, n: ms.length, exp: exp, pt: pt };
  });

  /* ---------- 精灵保育仓：精元放进孵化槽，过一段时间孵化出精灵 ---------- */
  var NURSERY_N = 3;
  var HATCH = { e_cooper: { sid: 'cooper', lv: 1, min: 480 }, e_glen: { sid: 'glen', lv: 1, min: 480 }, e_odo: { sid: 'odo', lv: 1, min: 480 }, e_leafcat: { sid: 'leafcat', lv: 1, min: 480 }, e_pluto: { sid: 'pluto', lv: 1, min: 720 }, e_leiming: { sid: 'leiming', lv: 1, min: 480, shiny: 0.1 } };   // shiny：孵出异色的概率
  // 2026-11-01 圣晶石召唤：当期 UP 精灵的精元（sum: 'up'，算珍贵）和稀有精灵的精元（sum: 'rare'，不改变这些精灵的稀有度）。召唤池按这份名单，新出的稀有精灵不会自动加进来
  HATCH.e_inkarm = { sid: 'inkarm', lv: 1, min: 480, sum: 'up' };
  HATCH.e_phantom = { sid: 'phantom', lv: 1, min: 480, sum: 'up' };
  ['kaleo', 'leaf', 'squid', 'shroom', 'turkey', 'siren', 'hauris'].forEach(function (s) { HATCH['e_' + s] = { sid: s, lv: 1, min: 480, sum: 'rare' }; });
  function giftableEssence(k) {
    return typeof k === 'string' && Object.prototype.hasOwnProperty.call(HATCH, k) && relTier(HATCH[k].sid) >= 0;
  }
  function nurseryRec(a) { if (!a.nursery || !Array.isArray(a.nursery.slots)) a.nursery = { slots: [] }; while (a.nursery.slots.length < NURSERY_N) a.nursery.slots.push(null); return a.nursery; }
  function inNursery(a, u) { return u != null && !!(a.nursery && a.nursery.keeper === u); }
  function nurseryRank(a) {
    return a.nursery && a.nursery.keeper != null ? LIFE.level(ACC.mon(a, a.nursery.keeper), 'nurse') : 0;
  }
  function hatchRate(a, x) { return x.rate == null ? nurseryRank(a) : x.rate; }
  function hatchWork(a, x, now) {
    var total = HATCH[x.k].min * 60000;
    return Math.min(total, (x.work || 0) + Math.max(0, now - (x.at || x.t)) * (10 + hatchRate(a, x)) / 10);
  }
  function hatchLeft(a, x, now) { return Math.ceil((HATCH[x.k].min * 60000 - hatchWork(a, x, now)) * 10 / (10 + hatchRate(a, x))); }
  var HATCH_ENERGY = 20;
  function nurseryLocked(a, now) {
    return !!(a.nursery && Array.isArray(a.nursery.slots) && a.nursery.slots.some(function (x) { return x && HATCH[x.k] && hatchLeft(a, x, now) > 0; }));
  }
  function nurseryAssist(a, now) {
    var rank = nurseryRank(a);
    return rank && staffSpend(a, a.nursery.keeper, now, HATCH_ENERGY) ? rank : 0;
  }
  function nurseryAssign(a, u, now) {
    var N = nurseryRec(a), previous = N.keeper;
    if (previous === u) return;
    var slots = N.slots.filter(function (x) { return x && HATCH[x.k]; });
    slots.forEach(function (x) { x.work = hatchWork(a, x, now); x.at = now; });
    staffPlacement(a, previous, false, now); staffPlacement(a, u, true, now);
    N.keeper = u;
    slots.forEach(function (x) { x.rate = x.work < HATCH[x.k].min * 60000 ? nurseryAssist(a, now) : 0; });
  }
  function nurseryBlock(a, m) {
    if (!LIFE.level(m, 'nurse')) return '这只精灵没有保育技能。';
    if (inHome(a, m.u) || inFarm(a, m.u) || inForge(a, m.u) || (a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(m.u) >= 0)) return '请先从目前的场景收回这只精灵。';
    return '';
  }
  // { a: 'put', i, k } / { a: 'hatch', i }
  TX.add('hatch', function (a, args, env) {
    var N = nurseryRec(a), i = int(args.i), act = String(args.a || '');
    if (act === 'keeper') {
      var keeper = N.keeper == null ? null : N.keeper;
      if (args.from !== keeper) return no('保育精灵已变化，请重新选择。');
      if (args.u !== keeper && nurseryLocked(a, env.now)) return no('孵化进行中，完成后才能更换保育精灵。');
      if (args.u !== null) {
        var why = nurseryBlock(a, ACC.mon(a, args.u));
        if (why) return no(why);
        if (args.u !== keeper && !staffEnergy(a, args.u, env.now)) return no('这只精灵的精力已经用完了。');
      }
      nurseryAssign(a, args.u, env.now);
      return { ok:true, rank:nurseryRank(a) };
    }
    if (!(i >= 0 && i < NURSERY_N)) return no('没有这个孵化槽');
    if (act === 'put') {
      var k = String(args.k || ''), I = items(a);
      if (N.slots[i]) return no('这个孵化槽里已经有精元了');
      if (!HATCH[k] || !(I[k] > 0)) return no('没有这种精元了');
      if (!nurseryRank(a)) return no('请先派驻一只会保育的精灵。');
      if (staffEnergy(a, N.keeper, env.now) < HATCH_ENERGY) return no('保育精灵需要 20 点精力才能开始孵化。');
      var rate = nurseryAssist(a, env.now);
      if (!rate) return no('保育精灵的精力不足。');
      I[k]--; N.slots[i] = { k: k, t: env.now, rate:rate };
      return { ok: true };
    }
    if (act === 'hatch') {
      var x = N.slots[i], H = x && HATCH[x.k]; if (!H) return no('孵化槽是空的');
      if (hatchLeft(a, x, env.now)) return no('还没到孵化的时候');
      var sh = H.shiny && env.rand() < H.shiny ? 1 : 0;
      var gm = ACC.giveMon(a, H.sid, H.lv, env, sh); N.slots[i] = null;
      return { ok: true, u: gm.m.u, added: gm.added, shiny: !!sh };
    }
    return no('不支持的操作');
  });

  /* ---------- 送精灵：剧情、邮件、排位奖励、炙热核心的火月鼠 ----------
   * 每份只送一次，记在 a.giftGot。{ k: 'story' | 'mail' | 'rank' | 'fm', id } */
  var STORY_GIFT = { mingming: [{ sid: 'aegis', lv: 10 }] };
  var RANK_GIFT = {}; // S2 精灵奖励改为星耀段位的兑换券
  var FM = { need: 3, lv: 18 };
  function rankBest(data) { try { var R = JSON.parse((data && data['hs-rank-v1']) || 'null'); return R ? Math.max(R.best || 0, R.r || 0) : 0; } catch (e) { return 0; } }
  // 神秘精灵兑换券（第一届做题大王争霸赛）：1 张换一只 LV10 的尖盔虫 + 200 个花剑圆弧（2026-11-02）
  var CT_REDEEM = { sid: 'tiago', lv: 10, items: { fencArc: 200 } };
  // S1争霸赛精灵分享券（2026-11-02）：送一只 LV10 尖盔虫 + 200 花剑圆弧给一位好友（服务器记下，对方下次同步邮箱时收到邮件）
  TX.add('ctShare', function (a, args, env) {
    if (!a.items || !(a.items.ctShare >= 1)) return no('没有精灵分享券');
    var r = env.fetch ? env.fetch('ctShare', String(args.to || '')) : null;
    if (!r || !r.ok) return no((r && r.err) || '要联网登录后才能分享');
    a.items.ctShare--; if (!a.items.ctShare) delete a.items.ctShare;
    return { ok: true, to: r.to, name: r.name };
  });
  TX.add('ctRedeem', function (a, args, env) {
    if (!a.items || !(a.items.ctTicket >= 1)) return no('没有神秘精灵兑换券');
    a.items.ctTicket--; if (!a.items.ctTicket) delete a.items.ctTicket;
    var gm = ACC.giveMon(a, CT_REDEEM.sid, CT_REDEEM.lv, env); ACC.seeMon(a, CT_REDEEM.sid, CT_REDEEM.lv); ACC.addItems(a, CT_REDEEM.items);
    return { ok: true, u: gm.m.u, added: gm.added };
  });
  TX.add('gift', function (a, args, env) {
    var k = String(args.k || ''), id = String(args.id || ''), key = k + ':' + id, list = null, extra = {};
    if (!a.giftGot) a.giftGot = {};
    if (a.giftGot[key]) return no('已经领过了');
    if (k === 'story') { if (!ACC.done(a, id)) return no('还没读完这段剧情'); list = STORY_GIFT[id]; }
    else if (k === 'mail') {
      var M0 = (typeof MAILS !== 'undefined' ? MAILS : []).filter(function (x) { return x.id === id; })[0];
      if (M0) { if (M0.to && M0.to.indexOf(a.name) < 0 && M0.to.indexOf(env.user) < 0) return no('这封邮件不是给你的'); list = M0.att && M0.att.mons; }   // to 里写登录账号名或做题家名字都行
      else if (/^ctshare-/.test(id)) { if (!(a.mail || []).some(function (y) { return y && y.id === id; })) return no('没有这封邮件'); list = [{ sid: 'tiago', lv: 10 }]; }   // 好友用「S1争霸赛精灵分享券」送来的尖盔虫（2026-11-02）
      else if (/-king-gift$/.test(id)) { if (rankBest(env.data) < 10) return no('还没达到王者段位'); list = RANK_GIFT[10]; }
    }
    else if (k === 'rank') { if (id.split(':')[0] !== RANK_SEASON.id) return no('该赛季精灵奖励已结束'); var r = int(+id.split(':').pop()); if (!(rankBest(env.data) >= r)) return no('还没达到这个段位'); list = RANK_GIFT[r]; }
    else if (k === 'fm') {
      if (a.fmNpc) return no('火月鼠已经跟你走了');
      var fire = ACC.team(a).filter(function (m) { return SPMAP[m.sid] && SPMAP[m.sid].types.indexOf('火') >= 0; }).length;
      if (fire < FM.need) return no('配队里还要带 ' + FM.need + ' 只火系精灵');
      list = [{ sid: 'firemouse', lv: FM.lv }]; a.fmNpc = 1; extra.fm = true;
    }
    if (!list || !list.length) return no('没有可以领的精灵');
    a.giftGot[key] = env.now;
    var got = list.filter(function (g) { return SPMAP[g.sid]; }).map(function (g) { var gm = ACC.giveMon(a, g.sid, g.lv, env, g.shiny); ACC.seeMon(a, g.sid, g.lv); return { u: gm.m.u, added: gm.added }; });
    return { ok: true, mons: got };
  });

  // 个体昵称与权限由服务器交易保存；空名字恢复当前形态的默认名。
  var MON_NAME_MAX = 12;
  TX.add('monRename', function (a, args) {
    var m = monOf(a, args);
    if (!m) return no('找不到这只精灵');
    if (!m.renameUnlocked) return no('请先对这只精灵使用命名牌。');
    if (typeof args.name !== 'string') return no('请输入名字。');
    var v = args.name.trim();
    if (Array.from(v).length > MON_NAME_MAX) return no('名字最多 ' + MON_NAME_MAX + ' 个字。');
    if (/[<>\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/.test(v)) return no('名字不能包含控制字符或尖括号。');
    var contentErr = CONTENT.error(v, '精灵名字');
    if (contentErr) return no(contentErr);
    if (v) m.nickname = v; else delete m.nickname;
    return { ok: true, name: v, msg: v ? '已改名为「' + v + '」。' : '已恢复默认名字。' };
  });

  /* ---------- 冶炼坊：配方时间以秒/份计，队列按时间顺序离线推进 ---------- */
  var FORGE = [
    { id:'cap2', out:{ cap2:1 }, need:{ g_sand:50 }, sec:30 },
    { id:'cap3', out:{ cap3:1 }, need:{ g_core:10 }, sec:90 },
    { id:'pot100', out:{ pot100:1 }, need:{ c_herb:1 }, sec:15 },
    { id:'pot200', out:{ pot200:1 }, need:{ c_herb:2 }, sec:25 },
    { id:'pp10', out:{ pp10:1 }, need:{ c_flower:3 }, sec:20 },
    { id:'pp20', out:{ pp20:1 }, need:{ c_flower:5 }, sec:35 },
    { id:'fruit1', out:{ fruit1:1 }, need:{ c_exp:10 }, sec:30 },
    { id:'antidote', out:{ antidote:1 }, need:{ m_psac:1, c_herb:5 }, sec:45 },
    { id:'bowl', out:{ c_bowl:1 }, need:{ c_rice:500 }, sec:45 },
    { id:'lcEssence', out:{ e_leafcat:1 }, need:{ m_lcleaf:5 }, sec:300 },
    { id:'nameTag', out:{ nameTag:1 }, need:{ g_core:5 }, sec:60 },
    { id:'formDev', out:{ formDev:1 }, need:{ g_core:6, g_sand:300 }, sec:120 },
    { id:'horn', out:{ m_horn:1 }, need:{ m_hfhorn:60 }, sec:180 }
  ];
  var FORGE_Q = 120, FORGE_QUEUE_MAX = 12;
  function forgeRecipe(id) { return FORGE.find(function (r) { return r.id === id; }); }
  function forgeState(a) {
    var F = a.forge;
    return F && Array.isArray(F.jobs) && Number.isSafeInteger(F.seq) ? F : { seq:0, staff:null, jobs:[] };
  }
  function forgeStaffLocked(a, now) {
    return forgeState(a).jobs.some(function (job) { return job.from <= now && now < job.until; });
  }
  function inForge(a, u) { return u != null && !!(a.forge && a.forge.staff === u); }
  function forgeRanks(a) {
    var u = forgeState(a).staff, staff = u == null ? null : ACC.mon(a, u);
    return { speed:LIFE.level(staff, 'smelt'), luck:LIFE.level(staff, 'luck') };
  }
  function forgeBlock(a, m) {
    if (!LIFE.level(m, 'smelt') && !LIFE.level(m, 'luck')) return '这只精灵没有冶炼或幸运技能。';
    if (inHome(a, m.u) || inFarm(a, m.u) || inNursery(a, m.u) || (a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(m.u) >= 0)) return '请先从目前的场景收回这只精灵。';
    return '';
  }
  function forgeDuration(work, speed) { return Math.ceil(work * 10 / (10 + speed)); }
  function forgeSchedule(job, from, ranks, worker) {
    job.from = from;
    job.until = from + forgeDuration(job.work, ranks.speed);
    job.speed = ranks.speed; job.luck = ranks.luck; job.worker = worker;
  }
  var FORGE_BASELINE = { speed:0, luck:0 };
  // worker 只在这批尚未扣除精力时保留。等待中的订单为预计开炉预留额度。
  function forgeReservations(F, u, cutoff) {
    return u == null ? 0 : F.jobs.filter(function (j) { return j.worker === u && j.from <= cutoff; }).length;
  }
  function forgeCapacity(a, F, now) {
    return F.staff == null ? 0 : farmEnergy(a.farm || {}, ACC.mon(a, F.staff), now);
  }
  function forgeNextRanks(a, now) {
    var F = forgeState(a);
    return forgeCapacity(a, F, now) > forgeReservations(F, F.staff, Infinity) ? forgeRanks(a) : FORGE_BASELINE;
  }
  function forgeSettle(a, now) {
    forgeState(a).jobs.forEach(function (j) {
      if (j.worker != null && j.from <= now) { staffSpend(a, j.worker, now); j.worker = null; }
    });
  }
  function forgeReschedule(a, now, keepActive) {
    var F = forgeState(a), next = now, ranks = forgeRanks(a), slots = forgeCapacity(a, F, now);
    F.jobs.forEach(function (job) {
      if (job.until <= now) return;
      if (keepActive && job.from <= now) { next = job.until; return; }
      job.work -= Math.max(0, now - job.from) * (10 + job.speed) / 10;
      var assisted = slots > 0 && (ranks.speed || ranks.luck);
      if (assisted) slots--;
      forgeSchedule(job, next, assisted ? ranks : FORGE_BASELINE, assisted ? F.staff : null);
      next = job.until;
    });
  }
  function forgeAssign(a, u, now) {
    var F = forgeState(a);
    if (F.staff === u) return;
    forgeSettle(a, now);
    staffPlacement(a, F.staff, false, now); staffPlacement(a, u, true, now);
    a.forge = F;
    a.forge.staff = u;
    forgeReschedule(a, now);
  }
  // 特产互换：每 GX_IN 个换 GX_OUT 个；马亚尔晶体只能换出去，每 10 个换 10 个
  var GX_KEYS = ['floraJade', 'kbDrop', 'ppAsh', 'ltOrb', 'whFrost'], GX_IN = 10, GX_OUT = 8;
  var GX_SRC = ['m_mcry'].concat(GX_KEYS);
  function gxOut(k) { return k === 'm_mcry' ? 10 : GX_OUT; }
  TX.add('forge', function (a, args, env) {
    var F = forgeState(a), now = env.now, act = args.a || 'queue';
    if (act === 'staff') {
      if (args.from !== F.staff) return no('派驻精灵已变化，请重新选择。');
      if (args.u !== F.staff && forgeStaffLocked(a, now)) return no('这批冶炼还在进行，完成后才能更换冶炼精灵。');
      var why = args.u === null ? '' : forgeBlock(a, ACC.mon(a, args.u));
      if (why) return no(why);
      if (args.u !== null && args.u !== F.staff && !staffEnergy(a, args.u, now)) return no('这只精灵的精力已经用完了。');
      forgeAssign(a, args.u, now);
      return { ok:true };
    }
    if (act === 'collect') {
      var through = int(args.through);
      var done = F.jobs.filter(function (job) { return job.until <= now && job.seq <= through; });
      if (!done.length) return no('还没有可以收获的产出。');
      forgeSettle(a, now);
      var gain = {}, bonus = 0, I = items(a);
      done.forEach(function (job) {
        var out = forgeRecipe(job.id).out, doubled = job.luck > 0 && env.rand() < job.luck / 10;
        if (doubled) bonus++;
        Object.keys(out).forEach(function (k) { gain[k] = (gain[k] || 0) + out[k] * job.n * (doubled ? 2 : 1); });
      });
      Object.keys(gain).forEach(function (k) { I[k] = (I[k] || 0) + gain[k]; });
      F.jobs = F.jobs.slice(done.length);
      return { ok:true, gain:gain, bonus:bonus };
    }
    if (act === 'cancel') {
      var index = F.jobs.findIndex(function (job) { return job.seq === args.seq && job.from > now; });
      if (index < 0) return no('只能取消尚未开炉的订单。');
      forgeSettle(a, now);
      var canceled = F.jobs.splice(index, 1)[0], need = forgeRecipe(canceled.id).need, refund = items(a);
      Object.keys(need).forEach(function (k) { refund[k] = (refund[k] || 0) + need[k] * canceled.n; });
      forgeReschedule(a, now, true);
      return { ok:true };
    }
    if (act !== 'queue') return no('没有这项冶炼操作。');
    if (args.after != null && args.after !== F.seq) return no('冶炼队列有更新，请重新确认。');
    if (F.jobs.length >= FORGE_QUEUE_MAX) return no('冶炼队列已满，请先收获或取消一批。');
    var r = forgeRecipe(args.id), n = int(args.n), stock = a.items || {};
    if (!r) return no('没有这个配方');
    if (!(n >= 1 && n <= FORGE_Q)) return no('数量不对');
    for (var k in r.need) if ((stock[k] || 0) < r.need[k] * n) return no('材料不够');
    forgeSettle(a, now);
    for (var k2 in r.need) stock[k2] -= r.need[k2] * n;
    var last = F.jobs[F.jobs.length - 1], job = { seq:++F.seq, id:r.id, n:n, work:r.sec * n * 1000 };
    var ranks = forgeNextRanks(a, now);
    forgeSchedule(job, last ? Math.max(now, last.until) : now, ranks, ranks.speed || ranks.luck ? F.staff : null);
    F.jobs.push(job); a.forge = F; forgeSettle(a, now);
    return { ok:true, job:job };
  });
  // { from, to, n }
  TX.add('gx', function (a, args, env) {
    var f = String(args.from || ''), t = String(args.to || ''), n = int(args.n), I = items(a);
    if (GX_SRC.indexOf(f) < 0 || GX_KEYS.indexOf(t) < 0 || f === t) return no('换不了');
    if (!(n >= 1 && n <= FORGE_Q) || (I[f] || 0) < GX_IN * n) return no('数量不够');
    I[f] -= GX_IN * n; I[t] = (I[t] || 0) + gxOut(f) * n;
    return { ok: true, out: gxOut(f) * n };
  });

  /* ---------- 太空种植园：基础 4 块田，按编号购买其余开放田块 ---------- */
  var FARM_N = 4, FARM_MAX = 20, PLOT_PRICE = [2000, 4000, 8000, 16000, 24000, 32000, 40000, 50000];
  var PLOT_GEMS = [0, 0, 0, 0, 5, 10, 15, 20], FARM_EXTRA_MAX = PLOT_PRICE.length;
  var SEED_PRICE = 100, SEED_SHOP = ['s_herb', 's_flower', 's_exp'], SEED_SHOP_MAX = 99;
  var FARM_BUYBACK = ['c_herb', 'c_flower', 'c_exp'], FARM_BUYBACK_PRICE = 5;
  var SEEDS = {
    s_herb: { name: '药草种子', d: '种下 8 小时后收获 40–60 份药草，有 20% 概率返还一颗种子。', crop: 'c_herb', min: 480, yield: 50, spread:10, back: 0.2 },
    s_flower: { name: '活力花种子', d: '种下 8 小时后收获 40–60 份活力花卉，有 20% 概率返还一颗种子。', crop: 'c_flower', min: 480, yield: 50, spread:10, back: 0.2 },
    s_exp: { name: '经验种子', d: '种下 8 小时后收获 40–60 个经验原果，有 20% 概率返还一颗种子。', crop: 'c_exp', min: 480, yield: 50, spread:10, back: 0.2 },
    s_rice: { name: '水稻种子', d: '在芙罗拉星击败野生精灵时偶尔掉落的稻种。种下去要 12 小时，收获一大把米饭，种子会退回来。', crop: 'c_rice', min: 720, yield: 250, back: 1 }
  };
  function farmN(a) { return FARM_N + Math.max(0, Math.min(FARM_EXTRA_MAX, (a && a.farm && a.farm.extra) | 0)); }
  function farmRec(a) { if (!a.farm || !Array.isArray(a.farm.plots)) a.farm = { plots: [], extra: (a.farm && a.farm.extra) | 0 }; var n = farmN(a); while (a.farm.plots.length < n) a.farm.plots.push(null); return a.farm; }
  function farmOpen(a) { return !!(a && ((a.story && a.story.plant && a.story.plant.done) || (a.farm && Array.isArray(a.farm.plots) && a.farm.plots.some(Boolean)))); }
  var FERTILIZER = { price:1000, size:10, bonus:.5 };
  var WATER = { gap:30 * 60000, boost:10 * 60000 };
  var STAFF_POINT_MS = 6 * 60000; // 每 6 分钟恢复 1 精力，继续兼容旧存档的休息毫秒数。
  function farmMatures(p) {
    return Math.max(p.waterAt || 0, p.t + SEEDS[p.seed].min * 60000 - (p.waters || 0) * WATER.boost);
  }
  function farmReady(p, now) { return !!(p && SEEDS[p.seed] && p.t > 0 && now >= farmMatures(p)); }
  function farmNextWater(p) { return (p.waterAt || p.t) + WATER.gap; }
  function farmWater(p, at) { p.waterAt = at; p.waters = (p.waters || 0) + 1; }
  var FARM_JOBS = ['sow', 'water', 'fertilize', 'harvest'];
  function farmJob(F, job) {
    var A = F && F.assist;
    if (!A || !A.garden) return null;
    return job === 'water' ? (A.u != null ? A : null) : A[job] || null;
  }
  function inFarm(a, u) {
    return u != null && FARM_JOBS.some(function (job) { var slot = farmJob(a.farm, job); return !!slot && slot.u === u; });
  }
  function farmHelperBlock(a, m, job) {
    if (!m) return '找不到这只精灵。';
    if (job !== 'harvest' && !LIFE.level(m, job)) return '这只精灵没有' + LIFE.SKILLS[job].name + '技能。';
    if (inHome(a, m.u)) return '请先从基地收回这只精灵。';
    if (a.spa && Array.isArray(a.spa.u) && a.spa.u.indexOf(m.u) >= 0) return '请先从温泉收回这只精灵。';
    if (inNursery(a, m.u)) return '请先从保育仓收回这只精灵。';
    if (inForge(a, m.u)) return '请先从冶炼房收回这只精灵。';
    var current = farmJob(a.farm, job);
    if (inFarm(a, m.u) && (!current || current.u !== m.u)) return '这只精灵正在代理其他工作。';
    return '';
  }
  function farmAssist(F, now) {
    var A = F.assist;
    if (!A) return A;
    if (!A.charge) A.charge = {};
    if (A.garden) return A;
    // 旧版基地安排清空。保留已结算的浇水和每只精灵的精力。
    A.garden = true; A.u = null; A.at = now;
    Object.keys(A.charge).forEach(function (u) {
      var C = A.charge[u];
      if (C.restAt == null) A.charge[u] = { ms:C.ms, restAt:now };
    });
    return A;
  }
  function staffEnergyMax(m) {
    if (!m) return 0;
    var st = ACC.shownStage(m);
    return st >= SPMAP[m.sid].evo.length - 1 ? 100 : st === 0 ? 40 : 70;
  }
  function farmChargeMs(F, m, now) {
    if (!m) return 0;
    var C = F.assist && F.assist.charge && F.assist.charge[m.u], full = STAFF_POINT_MS * staffEnergyMax(m);
    return C ? Math.min(full, C.ms + (C.restAt != null ? Math.max(0, now - C.restAt) : 0)) : full;
  }
  function farmEnergy(F, m, now) { return Math.floor(farmChargeMs(F, m, now) / STAFF_POINT_MS); }
  function staffPlacement(a, u, placed, now) {
    if (u == null || !a.farm || !a.farm.assist) return;
    var F = a.farm, A = farmAssist(F, now);
    if (A.charge[u]) A.charge[u] = { ms:farmChargeMs(F, ACC.mon(a, u), now), restAt:placed ? null : now };
  }
  function staffSpend(a, u, now, amount) {
    var ms = farmChargeMs(a.farm || {}, ACC.mon(a, u), now);
    var cost = STAFF_POINT_MS * (amount || 1);
    if (ms < cost) return false;
    var F = farmRec(a), A = farmAssist(F, now);
    if (!A) A = F.assist = { garden:true, u:null, at:now, charge:{} };
    A.charge[u] = { ms:ms - cost, restAt:null };
    return true;
  }
  function staffEnergy(a, u, now) {
    return Math.max(0, farmEnergy(a.farm || {}, ACC.mon(a, u), now) - forgeReservations(forgeState(a), u, now));
  }
  // 只结算已到点且仍在生长的田，离线期间也按实际到点顺序结算。
  function farmCare(a, now) {
    if (!farmOpen(a)) return 0;
    var F = a.farm, A = F && farmAssist(F, now);
    if (!A || A.u == null || !Array.isArray(F.plots)) return 0;
    var m = Array.isArray(a.mons) && ACC.mon(a, A.u);
    if (!m) { A.u = null; return 0; }
    var available = farmChargeMs(F, m, now), count = 0;
    while (available >= STAFF_POINT_MS) {
      var target = null, at = Infinity;
      F.plots.slice(0, farmN(a)).forEach(function (p) {
        if (!p || !SEEDS[p.seed] || !(p.t > 0)) return;
        var due = Math.max(A.at, farmNextWater(p));
        if (due <= now && due < at && due < farmMatures(p)) { at = due; target = p; }
      });
      if (!target) break;
      farmWater(target, at); available -= STAFF_POINT_MS; count++;
    }
    if (count) A.charge[A.u] = { ms:available, restAt:null };
    return count;
  }
  function farmView(a, now) {
    var F = a.farm || { plots:[] };
    var view = { extra:F.extra | 0, plots:(Array.isArray(F.plots) ? F.plots : []).slice(0, farmN(a)).map(function (p) { return p && Object.assign({}, p); }),
      assist:F.assist ? Object.assign({}, F.assist, { charge:Object.assign({}, F.assist.charge) }) : null };
    farmCare({ farm:view, mons:a.mons, story:a.story }, now);
    return view;
  }
  function farmCanSupply(a, now, job) {
    var F = a.farm, slot = farmJob(F, job), stock = a.items || {};
    if (!slot || !Array.isArray(F.plots) || !farmEnergy(F, ACC.mon(a, slot.u), now)) return false;
    if (job === 'sow') return stock[slot.seed] > 0 &&
      Array.from({ length:farmN(a) }).some(function (_, i) { return !F.plots[i]; });
    return stock.fertilizer > 0 && F.plots.slice(0, farmN(a)).some(function (p) { return p && SEEDS[p.seed] && !p.fertilized; });
  }
  function farmSupply(a, env) {
    var now = env.now;
    var worked = {};
    if (!farmOpen(a) || !a.farm || !a.farm.assist) return worked;
    var F = a.farm, I = items(a);
    ['sow', 'fertilize'].forEach(function (job) {
      var slot = farmJob(F, job);
      if (!farmCanSupply(a, now, job)) return;
      var available = farmChargeMs(F, ACC.mon(a, slot.u), now);
      for (var i = 0; i < farmN(a) && available >= STAFF_POINT_MS; i++) {
        var p = F.plots[i];
        if (job === 'sow') {
          if (p) continue;
          if (!(I[slot.seed] > 0)) break;
          I[slot.seed]--;
          F.plots[i] = farmPlantPlot(slot.seed, env);
        } else {
          if (!p || !SEEDS[p.seed] || p.fertilized) continue;
          if (!(I.fertilizer > 0)) break;
          I.fertilizer--; p.fertilized = true;
        }
        available -= STAFF_POINT_MS;
        worked[job] = slot.u;
      }
      F.assist.charge[slot.u] = { ms:available, restAt:null };
    });
    return worked;
  }
  var FARM_STEAL_DAY = 3000;
  function farmStealLeft(a, now) { var d = a && a.farmStealD; return Math.max(0, FARM_STEAL_DAY - (d && d.d === TX.bjDay(now) ? d.n | 0 : 0)); }
  function farmPlantPlot(seed, env) {
    var S = SEEDS[seed], p = { seed:seed, t:env.now };
    if (S.spread) p.baseYield = S.yield - S.spread + Math.floor(env.rand() * (2 * S.spread + 1));
    return p;
  }
  function farmYield(p) { return Math.floor((p.baseYield || SEEDS[p.seed].yield) * (p.fertilized ? 1 + FERTILIZER.bonus : 1)); }
  function farmLuck(a) {
    if (!Array.isArray(a.mons)) return 0;
    return FARM_JOBS.reduce(function (rank, job) {
      var slot = farmJob(a.farm, job), m = slot && ACC.mon(a, slot.u);
      return m ? Math.max(rank, LIFE.level(m, 'luck')) : rank;
    }, 0);
  }
  function farmNet(p) { return p && SEEDS[p.seed] ? Math.max(0, farmYield(p) - Math.max(0, p.st | 0)) : 0; }
  function farmHarvestPlot(a, i, rand) {
    var p = a.farm.plots[i], S = SEEDS[p.seed], I = items(a), back = S.back >= 1 || rand() < S.back ? 1 : 0, n = farmNet(p);
    var luck = farmLuck(a), doubled = n > 0 && luck > 0 && rand() < luck / 10;
    if (doubled) n *= 2;
    I[S.crop] = (I[S.crop] || 0) + n;
    if (back) I[p.seed] = (I[p.seed] || 0) + back;
    a.farm.plots[i] = null;
    return { ok:true, i:i, crop:S.crop, n:n, seed:p.seed, back:back, doubled:doubled, stolen:p.st | 0, plantedAt:p.t };
  }
  // 按成熟顺序分配精力，好友查看时也用同一批田判断能否偷菜。
  function farmHarvestTargets(a, F, now) {
    var slot = farmJob(F, 'harvest'), m = slot && Array.isArray(a.mons) && ACC.mon(a, slot.u);
    var energy = m ? farmEnergy(F, m, now) : 0;
    if (!energy || !Array.isArray(F.plots) || !farmOpen(a)) return [];
    var ready = [];
    F.plots.slice(0, farmN(a)).forEach(function (p, i) {
      if (farmReady(p, now)) ready.push({ i:i, at:farmMatures(p) });
    });
    return ready.sort(function (a, b) { return a.at - b.at || a.i - b.i; })
      .slice(0, energy).map(function (row) { return row.i; });
  }
  function farmHarvestAssist(a, env) {
    var F = a.farm, targets = farmHarvestTargets(a, F, env.now);
    if (!targets.length) return [];
    var u = farmJob(F, 'harvest').u;
    return targets.map(function (i) {
      staffSpend(a, u, env.now);
      return farmHarvestPlot(a, i, env.rand);
    });
  }
  function farmWork(a, env, harvested) {
    var worked = farmSupply(a, env), by = farmJob(a.farm, 'harvest'), next = farmHarvestAssist(a, env);
    if (next.length) {
      worked.harvest = by.u;
      Object.assign(worked, farmSupply(a, env));
    }
    return { ok:true, worked:worked, harvested:harvested ? harvested.concat(next) : next };
  }
  function farmStealView(p, thief, cap, now) {
    var s = p && SEEDS[p.seed];
    if (!s) return { n: 0, why: 'empty' };
    if (!farmReady(p, now)) return { n: 0, why: 'young' };
    if (Array.isArray(p.sb) && p.sb.indexOf(thief) >= 0) return { n: 0, why: 'done' };
    var room = Math.floor(farmYield(p) / 2) - Math.max(0, p.st | 0);
    if (room <= 0) return { n: 0, why: 'half' };
    if (!(cap > 0)) return { n: 0, why: 'cap' };
    var n = Math.min(Math.floor(farmNet(p) / 10), room, Math.floor(cap));
    return n > 0 ? { n: n } : { n: 0, why: 'half' };
  }
  var FARM_STEAL_WHY = { empty: '这块田没有作物', young: '作物成熟以后才能偷', done: '这一轮你已经偷过这块田了', half: '这块田已经被偷走一半了', cap: '今天偷菜已达到 ' + FARM_STEAL_DAY + ' 份的上限' };
  function farmStealFrom(a, i, thief, cap, now) {
    if (!farmOpen(a)) return { err: '对方的种植园还没开放' };
    if (!(i >= 0 && i < farmN(a) && i === Math.floor(i))) return { err: '没有这块田' };
    farmCare(a, now);
    if (farmHarvestTargets(a, a.farm, now).indexOf(i) >= 0) return { err: '这块田由代理精灵收获。' };
    var p = a.farm && a.farm.plots && a.farm.plots[i], v = farmStealView(p, thief, cap, now);
    if (!v.n) return { err: FARM_STEAL_WHY[v.why] || '现在偷不了' };
    p.st = Math.max(0, p.st | 0) + v.n;
    p.sb = (Array.isArray(p.sb) ? p.sb : []).concat([thief]).slice(-100);
    return { n: v.n, crop: SEEDS[p.seed].crop, seed: p.seed, i: i, plantedAt: p.t, stolen: p.st, remaining: farmNet(p) };
  }
  TX.add('farmSteal', function (a, args, env) {
    var cap = farmStealLeft(a, env.now); if (!cap) return no(FARM_STEAL_WHY.cap);
    if (typeof args.i !== 'number' || !Number.isInteger(args.i)) return no('没有这块田');
    var r = env.fetch && env.fetch('farmSteal', { owner: String(args.owner || ''), i: +args.i, cap: cap });
    if (!r) return no('联网登录后才能去好友的种植园偷菜');
    if (r.err) return no(r.err);
    if (!SEEDS[r.seed] || SEEDS[r.seed].crop !== r.crop || !Number.isInteger(r.n) || !(r.n > 0 && r.n <= cap)) return no('种植园结算失败，请刷新后重试');
    var d = TX.bjDay(env.now), s = a.farmStealD && a.farmStealD.d === d ? a.farmStealD : { d: d, n: 0 };
    s.n = (s.n | 0) + r.n; a.farmStealD = s;
    var I = items(a); I[r.crop] = (I[r.crop] || 0) + r.n;
    return { ok: true, n: r.n, crop: r.crop, left: FARM_STEAL_DAY - s.n };
  });
  // { a: 'plant', i, seed } / { a: 'harvest', i }
  TX.add('farm', function (a, args, env) {
    var F = farmRec(a), i = int(args.i), I = items(a), action = args.a;
    var cared = farmCare(a, env.now);
    function plant(j, seed) {
      I[seed]--; F.plots[j] = farmPlantPlot(seed, env);
      return { ok:true, i:j, seed:seed, plantedAt:env.now };
    }
    if (args.a === 'care') return Object.assign(farmWork(a, env), { watered:cared });
    if (args.a === 'helper') {
      if (!farmOpen(a)) return no('种植园还没有开放。');
      var job = args.job === undefined ? 'water' : args.job;
      if (FARM_JOBS.indexOf(job) < 0) return no('没有这个代理职位。');
      var slot = farmJob(F, job), current = slot ? slot.u : null;
      if (args.from !== current) return no('展示位里的精灵已变化，请重新选择。');
      if (args.u !== null) {
        var m = Number.isInteger(args.u) && Array.isArray(a.mons) ? ACC.mon(a, args.u) : null;
        var why = farmHelperBlock(a, m, job);
        if (why) return no(why);
        if (current !== m.u && !farmEnergy(F, m, env.now)) return no('这只精灵的精力已经用完了。');
        if (job === 'sow' && !Object.prototype.hasOwnProperty.call(SEEDS, args.seed)) return no('请先选择播种用的种子。');
      }
      var alreadyHarvested = [];
      if (current !== args.u) {
        if (job === 'harvest' && current != null) alreadyHarvested = farmHarvestAssist(a, env);
        var A = F.assist || (F.assist = { garden:true, u:null, at:env.now, charge:{} });
        staffPlacement(a, current, false, env.now);
        staffPlacement(a, args.u, true, env.now);
        if (job === 'water') { A.u = args.u; A.at = env.now; }
      }
      if (job === 'sow' && args.u != null) F.assist.sow = { u:args.u, seed:args.seed };
      if (job === 'fertilize' && args.u != null) F.assist.fertilize = { u:args.u };
      if (job === 'harvest' && args.u != null) F.assist.harvest = { u:args.u };
      if (job !== 'water' && args.u === null && F.assist) delete F.assist[job];
      var watered = cared + farmCare(a, env.now);
      return Object.assign(farmWork(a, env, alreadyHarvested), { watered:watered });
    }
    if (action === 'plantAll' || action === 'harvestAll') {
      if (!farmOpen(a)) return no('种植园还没有开放。');
      var seed = String(args.seed || ''), planting = action === 'plantAll', list = [];
      if (planting && (!SEEDS[seed] || !(I[seed] > 0))) return no('没有这种种子了。');
      for (var j = 0; j < farmN(a); j++) {
        var plot = F.plots[j];
        if (planting && !plot && I[seed] > 0) list.push(plant(j, seed));
        if (!planting && farmReady(plot, env.now)) list.push(farmHarvestPlot(a, j, env.rand));
      }
      if (!list.length) return no(planting ? '没有空着的田。' : '还没有成熟的作物。');
      return { ok:true, list:list, worked:farmSupply(a, env) };
    }
    if (!(i >= 0 && i < farmN(a))) return no('没有这块田');
    if (args.a === 'plant') {
      var sd = String(args.seed || '');
      if (F.plots[i]) return no('这块田已经种上了');
      if (!SEEDS[sd] || !(I[sd] > 0)) return no('没有这种种子了');
      var planted = plant(i, sd);
      planted.worked = farmSupply(a, env);
      return planted;
    }
    var p = F.plots[i], S = p && SEEDS[p.seed];
    if (!S || (args.t != null && p.t !== args.t)) return no('这块田的作物已变化，请重新选择。');
    if (args.a === 'water') {
      if (farmReady(p, env.now)) return no('已经成熟了，可以收获。');
      if (env.now < farmNextWater(p)) return no('还没到下次浇水时间。');
      farmWater(p, env.now);
      return { ok:true, i:i };
    }
    if (args.a === 'fertilize') {
      if (p.fertilized) return no('这株作物已经施过肥了。');
      if (!(I.fertilizer > 0)) return no('肥料不足，可在种植商店购买。');
      I.fertilizer--; p.fertilized = true;
      return { ok:true, i:i, n:farmNet(p) };
    }
    if (args.a === 'harvest') {
      if (!farmReady(p, env.now)) return no('还没成熟');
      var harvested = farmHarvestPlot(a, i, env.rand);
      harvested.worked = farmSupply(a, env);
      return harvested;
    }
    return no('不支持的操作');
  });
  // 种植商店购买、作物收购和田块扩建。
  TX.add('seedShop', function (a, args, env) {
    var I = items(a);
    if (args.a === 'sell') {
      var crop = args.k, count = args.n;
      if (FARM_BUYBACK.indexOf(crop) < 0) return no('种植商店不收购这种作物。');
      if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(count * FARM_BUYBACK_PRICE)) return no('数量不对');
      if (!(I[crop] >= count)) return no('作物数量不足。');
      var revenue = count * FARM_BUYBACK_PRICE;
      I[crop] -= count; a.energy = (a.energy || 0) + revenue;
      return { ok:true, k:crop, n:count, energy:revenue };
    }
    var F = farmRec(a);
    if (args.k === 'fertilizer') {
      if ((a.energy || 0) < FERTILIZER.price) return no('能量不足');
      a.energy -= FERTILIZER.price; I.fertilizer = (I.fertilizer || 0) + FERTILIZER.size;
      farmSupply(a, env);
      return { ok:true, k:'fertilizer', cost:FERTILIZER.price, n:FERTILIZER.size };
    }
    if (args.k === 'plot') {
      var e = farmN(a) - FARM_N, n = args.n === undefined ? 1 : int(args.n), price = 0, crystals = 0;
      if (args.from != null && args.from !== FARM_N + e) return no('田块已经变化，请重新确认扩建数量。');
      if (!(n >= 1 && n <= FARM_EXTRA_MAX - e)) return no('目前最多开放 ' + (FARM_N + FARM_EXTRA_MAX) + ' 块田。');
      for (var j = 0; j < n; j++) { price += PLOT_PRICE[e + j]; crystals += PLOT_GEMS[e + j]; }
      if ((a.energy || 0) < price) return no('能量不足');
      if ((I.g_core || 0) < crystals) return no('圣晶石不足');
      a.energy -= price;
      if (crystals) I.g_core -= crystals;
      F.extra = e + n; farmRec(a);
      farmSupply(a, env);
      return { ok: true, k: 'plot', cost: price, crystals:crystals, n: farmN(a) };
    }
    var k = String(args.k || ''), n = int(args.n);
    if (SEED_SHOP.indexOf(k) < 0) return no('没有这种种子');
    if (!(n >= 1 && n <= SEED_SHOP_MAX)) return no('数量不对');
    var cost = SEED_PRICE * n; if ((a.energy || 0) < cost) return no('能量不足');
    a.energy -= cost; I[k] = (I[k] || 0) + n;
    farmSupply(a, env);
    return { ok: true, k: k, n: n, cost: cost };
  });

  /* ---------- 助战回报：好友借用了你名片上的助战精灵，每次 1000 能量 + 1000 累积经验（借用次数由服务器记） ---------- */
  var HELP_RW = { energy: 1000, exp: 1000 };
  TX.add('help', function (a, args, env) {
    var uses = (env.fetch && env.fetch('help')) || [], n = 0;
    uses.forEach(function (x) { n += Math.max(0, x.n | 0); });
    if (!n) return { ok: true, uses: [], n: 0 };
    a.energy = (a.energy || 0) + HELP_RW.energy * n; a.exp = (a.exp || 0) + HELP_RW.exp * n;
    return { ok: true, uses: uses, n: n };
  });

  /* ---------- 精灵大乱斗的奖励：胜者 2000、败者 1000 累积经验（平局各 1000；自己认输或掉线没有），每天最多 20000 ----------
   * 对战结果由服务器裁判记下（server/pvp.js），{ id: 对局编号 } */
  var BRAWL_WIN = 2000, BRAWL_LOSE = 1000, BRAWL_CAP = 20000;
  TX.add('brawlRw', function (a, args, env) {
    var rec = env.fetch && env.fetch('brawl', String(args.id || ''));
    if (!rec) return no('没有找到这场大乱斗的结果');
    if (!a.stats) a.stats = {};
    var d = TX.bjDay(env.now), had = a.brawlExp && a.brawlExp.d === d ? a.brawlExp.n || 0 : 0;
    var want = rec.none ? 0 : rec.r === 'win' ? BRAWL_WIN : BRAWL_LOSE, give = Math.max(0, Math.min(want, BRAWL_CAP - had));
    var dh = [];
    if (!rec.none) { a.stats.brawls = (a.stats.brawls || 0) + 1; if (typeof QST !== 'undefined') { dh = QST.hit(a, 'brawl', 1, env.now); if (rec.r === 'win') dh = dh.concat(QST.hit(a, 'brawlWin', 1, env.now)); } }
    if (give > 0) { a.brawlExp = { d: d, n: had + give }; a.exp = (a.exp || 0) + give; }
    return { ok: true, want: want, give: give, today: had + give, cap: BRAWL_CAP, none: !!rec.none, r: rec.r, daily: dh };
  });

  return { homeSlots: homeSlots, MON_NAME_MAX: MON_NAME_MAX, REL_TIER: REL_TIER, REL_SHINY: REL_SHINY, REL_MAX: REL_MAX, relTier: relTier, relExp: relExp, relPt: relPt, relBlock: relBlock, starterU: starterU, giftableEssence: giftableEssence,
    FORGE: FORGE, FORGE_Q: FORGE_Q, FORGE_QUEUE_MAX:FORGE_QUEUE_MAX, forgeState:forgeState, forgeStaffLocked:forgeStaffLocked, forgeRecipe:forgeRecipe, forgeRanks:forgeRanks, forgeNextRanks:forgeNextRanks, forgeBlock:forgeBlock, inForge:inForge, forgeDuration:forgeDuration, staffEnergy:staffEnergy, staffEnergyMax:staffEnergyMax, GX_KEYS: GX_KEYS, GX_IN: GX_IN, GX_OUT: GX_OUT, GX_SRC: GX_SRC, gxOut: gxOut,
    farmOpen: farmOpen, farmNet: farmNet, farmView: farmView, farmReady: farmReady, farmMatures: farmMatures, farmNextWater: farmNextWater, farmJob:farmJob, farmCanSupply:farmCanSupply, farmHarvestTargets:farmHarvestTargets, FARM_JOBS:FARM_JOBS, farmHelperBlock: farmHelperBlock, inFarm: inFarm, farmEnergy: farmEnergy, WATER: WATER, FERTILIZER: FERTILIZER, FARM_STEAL_DAY: FARM_STEAL_DAY, farmStealLeft: farmStealLeft, farmStealView: farmStealView, farmStealFrom: farmStealFrom,
    FARM_BUYBACK:FARM_BUYBACK, FARM_BUYBACK_PRICE:FARM_BUYBACK_PRICE,
    FARM_N:FARM_N, FARM_MAX:FARM_MAX, FARM_EXTRA_MAX:FARM_EXTRA_MAX, PLOT_PRICE:PLOT_PRICE, PLOT_GEMS:PLOT_GEMS, SEED_PRICE: SEED_PRICE, SEED_SHOP: SEED_SHOP, SEED_SHOP_MAX: SEED_SHOP_MAX, farmN: farmN, SEEDS: SEEDS, HELP_RW: HELP_RW, BRAWL_WIN: BRAWL_WIN, BRAWL_LOSE: BRAWL_LOSE, BRAWL_CAP: BRAWL_CAP, SPA_GAP: SPA_GAP, spaMons: spaMons, HOME_CAP_H: HOME_CAP_H, STEAL_DAY: STEAL_DAY, homeNet: homeNet, homeWatch:homeWatch, stealLeft: stealLeft, stealView: stealView, stealFrom: stealFrom, retireHomeDevice: retireHomeDevice, HATCH: HATCH, HATCH_ENERGY:HATCH_ENERGY, nurseryLocked:nurseryLocked, hatchLeft:hatchLeft, hatchWork:hatchWork, nurseryRank:nurseryRank, nurseryBlock:nurseryBlock, inNursery:inNursery, STORY_GIFT: STORY_GIFT, RANK_GIFT: RANK_GIFT, USE_ITEMS: USE_ITEMS, CAP_STEPS: CAP_STEPS, GEM_OF: GEM_OF, CAP_SID: CAP_SID, capGem: capGem, capNext: capNext, formLabel: formLabel, natText: natText,
    akaRefitUnits:akaRefitUnits, MON_ITEM_BATCH_MAX: MON_ITEM_BATCH_MAX, monItemMax: monItemMax, monItemPreview: monItemPreview, itemFits: itemFits, jadeMoves: jadeMoves, formOpts: formOpts, evRoom: evRoom, applyMonItem: applyMonItem };
})();
if (typeof module !== 'undefined') module.exports = GROW;
