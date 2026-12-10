/* 火锅菜单、服务器计时规则和共享桌面的状态。时间单位为毫秒。 */
var HOTPOT = (function () {
  'use strict';
  var RATE = 20, FEE = 24, DRINK = 3, MAX_DINERS = 6, ROUND = 180000, WAIT = 10000, DELIVERY = 15000, WAITER_BREAK = 20000;
  var ORDER_TIME = 20000, DRINK_POINTS = 20, WASTE_POINTS = 5, BROTH_SWITCH_POINTS = 5;
  var SHOP = { d17:30, d18:40, d19:50, d20:100 }, SHOP_MAX = 20;
  var TYPES = [['single', '单锅', 1], ['double', '鸳鸯锅', 2], ['triple', '奔驰锅', 3]];
  var DRINKS = [['cola','可乐','🥤',2800], ['apple','苹果汁','🧃',2300], ['milkTea','奶茶','🧋',4000],
    ['scottish','苏格兰汽水','🥤',3200], ['orange','橙汁','🍊',2500]];
  var BROTHS = [
    ['mala','麻辣',10,'#b23921'], ['clear','清汤',5,'#c7a764'], ['chicken','老鸡',6,'#ac7939'],
    ['oxtail','牛尾',7,'#8e4a34'], ['tomato','番茄',8,'#c85530'], ['pickled','酸菜',7,'#94864b'],
    ['curry','咖喱',8,'#c08c32'], ['satay','沙爹',8,'#95603a'], ['tomyum','冬阴功',9,'#b74726']
  ];
  // 每一项为编号、菜名、最佳秒数，末尾的 true 表示煮熟后会变色。
  var MENU = [
    ['冷菜', [
      ['soyBeef','酱牛肉',0], ['chickenFeet','泡脚凤爪',0], ['teaEgg','茶叶蛋',0],
      ['swissRoll','瑞士卷',0], ['dumpling','煎饺',0]
    ]],
    ['蔬菜类', [
      ['napa','大白菜',6,true], ['bokChoy','小白菜',4,true], ['spinach','菠菜',3], ['cauliflower','花菜',9],
      ['lettuce','生菜',3,true], ['enoki','金针菇',8], ['potato','土豆',14], ['yam','红薯',16],
      ['tofu','豆腐',10], ['kelp','海带',7], ['radish','白萝卜',13], ['lotus','藕片',11],
      ['konjac','魔芋丝',5], ['shiitake','香菇',12], ['yuba','腐竹',8], ['woodEar','木耳',9],
      ['frozenTofu','冻豆腐',12,true], ['friedTofu','油豆腐',7]
    ]],
    ['海鲜类', [
      ['clam','蛏子',8,true], ['crab','螃蟹',18], ['scallop','扇贝',10,true], ['prawn','大虾',9,true],
      ['mussel','青口',11,true], ['squid','乌贼',7], ['fishSlice','鱼片',6], ['cuttlefish','墨鱼仔',8]
    ]],
    ['丸滑类', [
      ['shrimpPaste','虾滑',12,true], ['bambooFish','竹鱼烧',11], ['tofuFish','豆腐鱼',10],
      ['fuzhouBall','福州鱼丸',15], ['fishBall','鱼丸',12], ['inkBall','墨鱼丸',13], ['crabStick','蟹肉棒',5]
    ]],
    ['肉类', [
      ['beef','牛肉片',5,true], ['lamb','羊肉片',6,true], ['pork','猪肉片',8,true],
      ['tripe','牛百叶',4], ['luncheon','午餐肉',5], ['duckBlood','鸭血',12,true]
    ]],
    ['主食类', [
      ['vermicelli','粉丝',7], ['wideNoodle','宽粉',14], ['riceCake','年糕',12],
      ['noodle','挂面',11], ['instantNoodle','方便面',8]
    ]]
  ];
  function byId(rows) { var map = Object.create(null); rows.forEach(function (r) { map[r[0]] = r; }); return map; }
  var FOOD = byId([].concat.apply([], MENU.map(function (g) { return g[1]; })));
  var TYPE = byId(TYPES), BROTH = byId(BROTHS), BEVERAGE = byId(DRINKS);
  function member(room, user) { return room.players.find(function (p) { return p.user === user && !p.left; }); }
  function diners(room) { return room.players.filter(function (p) { return !p.left; }); }
  function onPlate(room, user) {
    return room.served.filter(function (f) { return f.eatenAt == null && (room.multiplayer || f.user === user); });
  }
  function eatingDish(room, id) {
    return room.players.find(function (p) { return !p.left && p.eating && p.eating.kind === 'food' && p.eating.id === id; });
  }
  function fee(p) { return FEE + (p.drink ? DRINK : 0); }
  function table(id, host, name, multiplayer, now, clams) {
    return { id: id, host: host, multiplayer: multiplayer, phase: 'lobby', expires: now + 600000, version: 1,
      players: [{ user: host, name: name, drink: '', ice: false, drinkChosen: false }], invites: [], noClams: !clams,
      pot: '', broths: [], draft: {}, stock: {}, boiling: [], ready: [], served: [], waiter: null, seq: 0 };
  }
  function next(room) { room.version++; }
  function cancel(room, now) { room.phase = 'cancelled'; room.ended = now; next(room); }
  function score(room, p) {
    var food = room.served.filter(function (f) { return f.eatenAt != null && (!p || (f.eatenBy || f.user) === p.user); });
    var drinks = (p ? [p] : diners(room)).filter(function (d) { return d.drankAt != null; }).length;
    var brothBonus = food.reduce(function (n, f) { return n + (f.brothBonus || 0); }, 0);
    return { user:p && p.user, count:food.length, drinks:drinks, brothBonus:brothBonus,
      points:food.reduce(function (n, f) { return n + f.points; }, drinks * DRINK_POINTS + brothBonus) };
  }
  function finish(room, now) {
    var eaten = room.served.filter(function (f) { return f.eatenAt != null; });
    var players = diners(room).map(function (p) { return score(room, p); });
    var total = score(room), foodPoints = total.points - total.drinks * DRINK_POINTS - total.brothBonus;
    var wasted = room.served.length - total.count + room.boiling.length +
      Object.keys(room.stock).reduce(function (n, k) { return n + room.stock[k]; }, 0);
    var penalty = Math.min(total.points, wasted * WASTE_POINTS), points = total.points - penalty;
    room.phase = 'done'; room.ended = now;
    room.result = { points:points, count:total.count, drinks:total.drinks, brothBonus:total.brothBonus, mean:total.count ? Math.round(foodPoints / total.count) : 0,
      wasted:wasted, penalty:penalty, golden:eaten.filter(function (f) { return f.points === 100; }).length,
      reward:Math.ceil(points / (100 * players.length)), players:players, shared:room.multiplayer };
    next(room);
  }
  function startCooking(room, now, player) {
    room.lastOrder = { at:now, name:player && player.name, dishes:Object.assign({}, room.draft) };
    room.stock = room.draft; room.draft = {}; room.phase = 'cooking';
    room.ready = room.broths.map(function (b) { return now + BROTH[b][2] * 1000; });
    room.deadline = now + ROUND;
    delete room.orderDeadline;
  }
  function advance(room, now) {
    if (room.phase === 'done' || room.phase === 'cancelled') return false;
    var changed = false;
    if (room.phase === 'order') {
      if (!room.orderDeadline && now < room.expires) {
        room.orderDeadline = now + ORDER_TIME; next(room); return true;
      }
      if (room.orderDeadline && now >= room.orderDeadline) {
        startCooking(room, room.orderDeadline); changed = true;
      }
    }
    if (room.phase !== 'cooking') {
      if (now >= room.expires) { cancel(room, now); return true; }
      return false;
    }
    var cutoff = Math.min(now, room.deadline);
    diners(room).forEach(function (p) {
      var job = p.eating;
      if (!job || job.until > cutoff) return;
      if (job.kind === 'drink') p.drankAt = job.until;
      else {
        var food = room.served.find(function (f) { return f.id === job.id && f.eatenAt == null; });
        if (food) { food.eatenAt = job.until; food.eatenBy = p.user; }
      }
      delete p.eating; changed = true;
    });
    if (now >= room.deadline) { finish(room, room.deadline); return true; }
    var w = room.waiter;
    if (w && w.deliver && now >= w.deliver) {
      Object.keys(w.draft).forEach(function (k) { room.stock[k] = (room.stock[k] || 0) + w.draft[k]; });
      room.lastDelivery = w.deliver;
      room.waiterAgain = w.deliver + WAITER_BREAK;
      room.waiter = null; changed = true;
    }
    if (changed) next(room);
    return changed;
  }
  function eatTime(k) {
    var overrides = { teaEgg:2300, soyBeef:3000, chickenFeet:4700, swissRoll:2600, dumpling:2900, crab:6500, prawn:3900, clam:3700, mussel:3900 };
    return overrides[k] || 1500 + FOOD[k][2] * 200;
  }
  function drinkTime(p) { return BEVERAGE[p.drink][3] + (p.ice ? 400 : 0); }
  function windowMs(food) { return Math.max(1700, food[2] * 180); }
  function quality(food, age) {
    if (food[2] === 0) return 100;
    var best = food[2] * 1000, gap = windowMs(food);
    if (age >= best - gap && age <= best + gap) return 100;
    return Math.max(0, Math.min(99, Math.round(age < best ? 100 * age / (best - gap) : 100 - 100 * (age - best - gap) / (best + 10000))));
  }
  function outcome(food, age) {
    var points = quality(food, age);
    return { points: points, label: points === 100 ? '恰到好处' : age < food[2] * 1000 ? '火候不足' : '煮过头了' };
  }
  function changeOrder(draft, args, room) {
    var k = args.food, delta = args.delta;
    if (!FOOD[k] || k === 'clam' && room.noClams || delta !== 1 && delta !== -1) return '这道菜暂时不能点';
    var n = (draft[k] || 0) + delta;
    if (n < 0 || n > 3) return '每道菜可以点0–3份';
    if (n) draft[k] = n; else delete draft[k];
  }
  function plate(room, p, k, age, id, brothBonus) {
    var q = outcome(FOOD[k], age);
    room.served.push({ id: id, food: k, user: p.user, age: age, points: q.points, label: q.label, brothBonus:brothBonus || 0 });
  }
  function action(room, user, a, now, paid) {
    advance(room, now);
    var p = member(room, user), phase = room.phase, stock = room.stock, k = a.food;
    if (!p) return '你没有坐在这桌';
    if (phase === 'cooking' && p.eating) return '正在用餐，吃完后才能操作';
    if (a.action === 'cancel') {
      if (user !== room.host || phase === 'cooking' || phase === 'done' || phase === 'cancelled') return '这桌已经不能取消';
      cancel(room, now); return;
    }
    if (phase === 'lobby') {
      if (a.action === 'drink' && !paid(p.user) && (a.drink === '' || BEVERAGE[a.drink]) && typeof a.ice === 'boolean') {
        p.drink = a.drink; p.ice = !!a.drink && a.ice; p.drinkChosen = true;
      }
      else if (a.action === 'start' && user === room.host) {
        var list = diners(room);
        if (room.multiplayer && list.length < 2) return '联机至少需要两位玩家';
        if (!list.every(function (d) { return paid(d.user); })) return '请等所有人准备并付款';
        room.phase = 'type'; room.expires = now + 900000; room.invites = [];
      } else return '这桌还在等开席';
    } else if (phase === 'type' && a.action === 'type') {
      if (!TYPE[a.pot] || a.pot === 'triple' && (!room.multiplayer || diners(room).length <= 4)) return '奔驰锅仅限五人以上联机桌';
      room.pot = a.pot; room.broths = []; room.phase = 'broth';
    } else if (phase === 'broth' && a.action === 'back') {
      room.pot = ''; room.broths = []; room.phase = 'type';
    } else if (phase === 'broth' && a.action === 'broth') {
      if (!BROTH[a.broth]) return '没有这个锅底';
      var i = room.broths.indexOf(a.broth);
      if (i >= 0) room.broths.splice(i, 1);
      else if (room.broths.length < TYPE[room.pot][2]) room.broths.push(a.broth);
      else return '锅底已经选满';
    } else if (phase === 'broth' && a.action === 'brothDone') {
      if (room.broths.length !== TYPE[room.pot][2]) return '请选满锅底再点菜';
      room.phase = 'order'; room.orderDeadline = now + ORDER_TIME;
    } else if (phase === 'order' && a.action === 'portion') {
      var err = changeOrder(room.draft, a, room);
      if (err) return err;
    } else if (phase === 'order' && a.action === 'serveOrder') {
      if (!Object.keys(room.draft).length) return '先点一道菜吧';
      startCooking(room, now, p);
    } else if (phase === 'cooking') {
      var w = room.waiter;
      if (a.action === 'eat') {
        var dish = onPlate(room, user).find(function (f) { return f.id === a.id; });
        if (!dish) return '盘里没有这份可吃的菜';
        if (eatingDish(room, dish.id)) return '同桌玩家正在吃这份菜';
        p.eating = { kind:'food', id:dish.id, food:dish.food, until:now + eatTime(dish.food) };
      } else if (a.action === 'sip') {
        if (!BEVERAGE[p.drink] || p.drankAt != null) return '没有可喝的饮料';
        p.eating = { kind:'drink', until:now + drinkTime(p) };
      } else if (a.action === 'waiter' && !w) {
        if (room.waiterAgain > now) return '服务员刚离开，请稍等再叫';
        room.waiter = { arrives: now + WAIT, draft: {} };
      }
      else if (a.action === 'portion' && w && now >= w.arrives && !w.deliver) {
        var problem = changeOrder(w.draft, a, room);
        if (problem) return problem;
      } else if (a.action === 'addOrder' && w && now >= w.arrives && !w.deliver) {
        if (!Object.keys(w.draft).length) return '先选要加的菜';
        room.lastOrder = { at:now, name:p.name, dishes:Object.assign({}, w.draft) };
        w.deliver = now + DELIVERY;
      } else if (a.action === 'drop' || a.action === 'cold') {
        if (!FOOD[k] || !(stock[k] > 0)) return '这道菜没有剩余份数';
        if (a.action === 'cold') {
          if (FOOD[k][2] !== 0) return '这道菜要先放入锅里';
          plate(room, p, k, 0, ++room.seq);
        } else {
          if (FOOD[k][2] === 0) return '冷菜可以直接夹到盘里';
          if (!Number.isInteger(a.zone) || room.ready[a.zone] == null || now < room.ready[a.zone]) return '这格锅底还没烧开';
          var broth = room.broths[a.zone];
          var bonus = room.lastBroth && room.lastBroth !== broth ? BROTH_SWITCH_POINTS : 0;
          room.boiling.push({ id: ++room.seq, food: k, zone: a.zone, since: now, brothBonus:bonus });
          room.lastBroth = broth;
        }
        if (--stock[k] === 0) delete stock[k];
      } else if (a.action === 'scoop') {
        var index = room.boiling.findIndex(function (f) { return f.id === a.id; });
        if (index < 0) return '这份菜已经被捞走了';
        var food = room.boiling.splice(index, 1)[0];
        plate(room, p, food.food, now - food.since, food.id, food.brothBonus);
      } else return '当前无法进行这一步';
    } else return '当前无法进行这一步';
    next(room);
  }
  function transaction(acc, args, env) {
    var I = acc.items || {}, n = args.n;
    if (args.a === 'exchange') {
      if (!Number.isInteger(n) || n < 1 || n > 999) return { ok:false, err:'请输入1–999的整数' };
      if ((acc.energy || 0) < n * RATE) return { ok:false, err:'能量不足' };
      acc.energy -= n * RATE; I.hotpotPound = (I.hotpotPound || 0) + n; acc.items = I;
      return { ok:true, n:n };
    }
    if (args.a === 'redeem') {
      var price = SHOP[args.k];
      if (typeof price !== 'number' || !Number.isInteger(n) || n < 1 || n > SHOP_MAX) return { ok:false, err:'兑换的摆件或数量不正确' };
      var cost = price * n;
      if (!(I.hotpotApproval >= cost)) return { ok:false, err:'香巴辣老板的认可不足' };
      var base = acc.baseInv || (acc.baseInv = {}), deco = base.deco || (base.deco = {});
      deco[args.k] = (deco[args.k] || 0) + n;
      I.hotpotApproval -= cost;
      return { ok:true, n:n, cost:cost };
    }
    if (args.a !== 'pay' && args.a !== 'treat' && args.a !== 'settle') return { ok:false, err:'无效的火锅结算' };
    var proof = env.fetch && env.fetch('hotpot', args);
    if (!proof || proof.err) return { ok:false, err:proof && proof.err || '找不到这桌火锅' };
    var ticket = acc.hotpotTicket;
    if (args.a === 'pay' || args.a === 'treat') {
      if (proof.alreadyPaid) return { ok:true, charged:0 };
      if (ticket && ticket.id !== args.id) return { ok:false, err:'请先结算上一桌' };
      if (args.a === 'pay' && ticket && ticket.cost > 0) return { ok:true, charged:0 };
      if (args.a === 'treat' && ticket && (ticket.gifts || []).some(function (g) { return g.seat === proof.seat; })) return { ok:true, charged:0 };
      if (!(I.hotpotPound >= proof.cost)) return { ok:false, err:'英镑不足，请去王子街兑换' };
      ticket = ticket || { id:args.id, cost:0 };
      if (args.a === 'pay') ticket.cost = proof.cost;
      else { ticket.gifts = (ticket.gifts || []).concat([{ seat:proof.seat, cost:proof.cost }]); }
      I.hotpotPound -= proof.cost; acc.hotpotTicket = ticket;
      return { ok:true, charged:proof.cost };
    }
    var booked = ticket && ticket.id === args.id;
    var sponsored = proof.giftAt > (acc.hotpotGiftSettledAt || 0);
    if (!booked && !sponsored) return { ok:true, reward:0, refund:0 };
    var refund = booked ? proof.refund || 0 : 0;
    if (refund) I.hotpotPound = (I.hotpotPound || 0) + refund;
    if (proof.reward) I.hotpotApproval = (I.hotpotApproval || 0) + proof.reward;
    if (Number.isSafeInteger(proof.score) && proof.score >= 0) {
      var rank = acc.hotpotRank || { best:0, total:0, rounds:0 };
      rank.best = Math.max(rank.best, proof.score); rank.total += proof.score; rank.rounds++;
      acc.hotpotRank = rank;
    }
    acc.items = I;
    if (booked) delete acc.hotpotTicket;
    if (sponsored) acc.hotpotGiftSettledAt = proof.giftAt;
    return { ok:true, reward:proof.reward || 0, refund:refund };
  }
  return { RATE:RATE, FEE:FEE, DRINK:DRINK, ROUND:ROUND, DRINKS:DRINKS, BEVERAGE:BEVERAGE, MAX_DINERS:MAX_DINERS, WASTE_POINTS:WASTE_POINTS, BROTH_SWITCH_POINTS:BROTH_SWITCH_POINTS, SHOP:SHOP, SHOP_MAX:SHOP_MAX, MENU:MENU, FOOD:FOOD, TYPES:TYPES, TYPE:TYPE,
    BROTHS:BROTHS, BROTH:BROTH, member:member, diners:diners, fee:fee, table:table, next:next, cancel:cancel,
    advance:advance, action:action, outcome:outcome, score:score, onPlate:onPlate, eatingDish:eatingDish,
    eatTime:eatTime, drinkTime:drinkTime, transaction:transaction };
})();
if (typeof module !== 'undefined') module.exports = HOTPOT;
