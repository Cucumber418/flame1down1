'use strict';

const names = `
晚风绕舱 星屑汽水 芋头不加糖 冬青渡口 风筝没线 一尾橘子 迟到的领航员 薄荷木木 土豆要远航 南岸听雨
白糖小鹿 瓦蓝盒子 去看木星 桂花冰粉 山里有雾 夜航茶客 阿岚 纸月亮 蓝桉邮差 麦芽点心
桃子飞走了 风铃饼干 小满星图 十又一 小岛起床了 青柚佐茶 蹦跶两步 响铃蜗牛 盐烤花生 半盏乌龙
夕照小路 果粒开会 卷毛松鼠 冰箱偷雪 橘声 星河拾贝 阿晓的围巾 球球望远镜 多挖一铲 白昼烛光
沫沫不怕黑 西柚漏电 二两鱼丸 镜湖旧梦 荷包蛋船长 扁扁风车 麦田北角 浅湾未眠 星星请让路 今晚听风
鲸尾打结 青梅不酸 小沐 咸蛋面包 七层来信 偷喝热茶 分针慢几拍 莓莓工头 柴火夜话 听潮路过
奶盐松饼 八号萤火 溪桥下的风 一罐月光 竹影闲坐 云边望灯 石榴轻语 山坡放羊 灯下看海 低空飞行
晴空补给站 一小包海盐 小禾看船 朝雾游记 柠檬没电 檐角雪 蘑菇巡夜 绿砖小楼 晚星等车 豆沙余温
椿芽 去趟海边 枫糖松塔 大橘准点 冷杉枝头 槐叶书签 沉灯 霜前散步 春饼加葱 玻璃小鲸
柚子有信 笔尖星火 抱云慢走 夏末晴 阿雀啃面包 蜂蜜纳豆 桂枝一折 纪年以北 雨落青瓦 山莓留声`.trim().split(/\s+/);

const port = 'ship:鄂州';
const capacity = 5;
const shipPlaces = {
  鄂州:'鄂州港', 黄冈:'学院部', 武汉:'指挥中枢', 孝感:'孝感大厅', 随州:'编钟通讯站', 襄阳:'古城防卫部',
  十堰:'引擎舱', 神农架:'精灵保育区', 恩施:'生态舱', 宜昌:'三峡能源核心', 荆门:'物资仓储', 天门:'陆羽茶室',
  仙桃:'体能馆', 潜江:'食堂', 荆州:'典籍馆', 咸宁:'温泉生活区', 黄石:'冶炼工坊'
};
const earthPlaces = {
  gate:'省实验中学', flag:'校园升旗台', qiyi:'起义门', street:'彭刘杨路', bridge:'武汉长江大桥',
  desert:'鸣沙山', jslc:'酒泉发射中心', tower:'发射塔',
  rome_colosseum:'斗兽场', rome_forum:'古罗马遗址', rome_vittorio_bridge:'维托里奥·埃马努埃莱二世桥',
  edinburgh_princes_street:'王子街', edinburgh_docks:'漕运码头', edinburgh_the_mont:'牛尉之家',
  edinburgh_meadows:'咩Dows', edinburgh_hotpot:'香巴辣火锅', tenerife_district:'海岛街区', tenerife_island:'绝地海岛'
};
function create(E, start = Date.now(), random = Math.random) {
  const places = new Map();
  E.SHIP_ROUTE.forEach(id => { if (shipPlaces[id]) places.set('ship:' + id, shipPlaces[id]); });
  Object.entries(earthPlaces).forEach(([id, name]) => { if (E.BG[id]) places.set('earth:' + id, name); });
  for (const id of ['forest', 'grass', 'salt', 'kb_surf', 'kb_sea', 'kb_deep', 'pp_lava', 'pp_city']) {
    const region = E.PVE.regionById(id);
    if (region) places.set('field:' + id + ':0', region.name);
  }
  ['圣诞城堡', '秘密小屋', '杂货铺'].forEach((name, i) => places.set('field:hl_castle:' + i, name));
  ['圣诞仙境', '格伦高地'].forEach((name, i) => places.set('field:hl_wonderland:' + i, name));

  const scenes = Array.from(places.keys());
  const occupants = new Map(scenes.map(key => [key, new Set()]));
  const crew = new Map();
  const changes = new Set();
  const range = (min, max) => min + random() * (max - min);
  const pick = (items) => items[Math.floor(random() * items.length)];
  function spawn(group) {
    // 均匀散开，并给画面两侧的箭头留空。
    const lanes = [.28, .70, .48, .17, .82].filter(x =>
      Array.from(group).every(crewman => Math.abs(crewman.profile.pos.x - x) >= .10));
    return { x:lanes.length ? lanes[0] : range(.16, .84), y:range(.26, .78) };
  }
  function activity(crewman, resting) {
    const [kind, id] = crewman.scene.split(':');
    const name = places.get(crewman.scene) || (kind === 'field' ? E.PVE.regionById(id)?.name : { home:'基地', farm:'种植园', room:{ nursery:'精灵保育区', forge:'冶炼工坊', spa:'温泉生活区' }[id] }[kind]);
    return '在' + (name || '附近') + (resting ? '歇脚' : '散步');
  }
  function enter(crewman, scene, now) {
    const group = occupants.get(scene);
    crewman.profile.pos = spawn(group);
    crewman.scene = scene;
    crewman.travelAt = now + range(65_000, 180_000);
    crewman.activity = activity(crewman, false);
    group.add(crewman);
  }
  names.forEach((name, i) => {
    const user = 'sailor-' + String(i + 1).padStart(3, '0');
    const profile = { user, name, gender:i % 2 ? 'f' : 'm', outfit:{}, visitor:true };
    const crewman = { profile, moveAt:start + range(7000, 29_000) };
    crew.set(user, crewman);
    enter(crewman, i < 3 ? port : scenes[(i - 2) % scenes.length], start);
  });

  function summary(crewman) {
    const { user, name, gender, visitor } = crewman.profile;
    return { user, name, gender, visitor, managed:crewman.profile.managed, online:true, activity:crewman.activity };
  }
  function tick(now) {
    const changed = new Set(changes), moves = [];
    changes.clear();
    crew.forEach(crewman => {
      if (now < crewman.moveAt) return;
      const { scene, profile } = crewman;
      crewman.moveAt = now + range(9000, 28_000);
      if (now >= crewman.travelAt && now >= (crewman.activityUntil || 0) && (scene !== port || occupants.get(port).size > 2)) {
        const destinations = scenes.filter(key => key !== scene && occupants.get(key).size < capacity && (!crewman.canVisit || crewman.canVisit(key)));
        if (destinations.length) {
          occupants.get(scene).delete(crewman);
          enter(crewman, pick(destinations), now);
          changed.add(scene).add(crewman.scene);
          return;
        }
      }
      const resting = random() < .23;
      if (now >= (crewman.activityUntil || 0)) crewman.activity = activity(crewman, resting);
      if (resting) return;
      const { x, y } = profile.pos;
      const nextX = x + (x < .48 ? 1 : -1) * range(.13, .31);
      profile.pos = { x:nextX, y:Math.max(.18, Math.min(.86, y + range(-.23, .23))) };
      moves.push({ type:'scene-move', scene, user:profile.user, pos:profile.pos });
    });
    return { changed, moves };
  }

  return {
    tick,
    scene(key) { return Array.from(occupants.get(key) || [], crewman => crewman.profile).slice(0, capacity); },
    roster() { return Array.from(crew.values(), summary); },
    position(user) { return crew.get(user)?.scene; },
    update(user, { scene, label, until, acc, canVisit }, now = Date.now()) {
      const crewman = crew.get(user);
      if (!crewman) return;
      if (scene && scene !== crewman.scene) {
        changes.add(crewman.scene);
        occupants.get(crewman.scene)?.delete(crewman);
        if (!occupants.has(scene)) occupants.set(scene, new Set());
        enter(crewman, scene, now);
        changes.add(scene);
      }
      if (canVisit) crewman.canVisit = canVisit;
      if (label) { crewman.activity = label; crewman.activityUntil = until || now + 30_000; }
      if (acc) {
        const outfit = E.WARDROBE.outfit(acc);
        if (!crewman.profile.managed || JSON.stringify(outfit) !== JSON.stringify(crewman.profile.outfit)) {
          crewman.profile.managed = true;
          crewman.profile.outfit = outfit;
          changes.add(crewman.scene);
        }
      }
    },
    card(user) {
      const crewman = crew.get(user);
      return crewman ? { ...summary(crewman), outfit:crewman.profile.outfit, show:[] } : null;
    }
  };
}

module.exports = { create };
