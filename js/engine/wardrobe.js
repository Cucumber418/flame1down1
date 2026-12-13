/* 装扮由交易或剧情进度解锁，名片只投影已拥有且选中的部件。 */
var WARDROBE = (function () {
  'use strict';
  var MONT = [
    { id:'montShirt', slot:'top', name:'牛尉的上衣', icon:'mont-top' },
    { id:'montPants', slot:'pants', name:'牛尉的裤子', icon:'mont-pants' },
    { id:'montShoes', slot:'shoes', name:'牛尉的鞋子', icon:'mont-shoes' }
  ];
  var MONT_SCENE = 'edinburgh_the_mont';
  var PHOTO_SCENE = 'edinburgh_bs';
  var PHOTO_BACKDROPS = { edinburgh_bs:'商学院外廊', graduation_walk:'林荫小径', graduation_lounge:'学院休息室', graduation_entry:'商学院门牌' };
  var GRADUATION = [
    { id:'graduationCap', slot:'head', name:'学士帽', icon:'graduation-cap' },
    { id:'graduationGown', slot:'top', name:'毕业袍', icon:'graduation-gown' }
  ];
  var PHOTO_UNIFORM = { head:'graduationCap', hair:'basicHair', top:'graduationGown', pants:null, face:null, accessory:null };
  var WINTER_SALE_END = Date.UTC(2027, 0, 30, 16); // 北京时间 2027 年 1 月 31 日零点下架
  var MIEPU_HAT = { id:'miepuHat', slot:'head', name:'咩扑帽子', icon:'miepu-hat', coin:'energy', price:5000, saleEnd:WINTER_SALE_END };
  var MIEPU_COAT = { id:'miepuCoat', slot:'top', name:'咩扑大衣', icon:'miepu-coat', coin:'energy', price:5000, saleEnd:WINTER_SALE_END };
  var MIEPU_HAIR = { id:'miepuHair', slot:'hair', name:'咩扑发型', icon:'miepu-hair', coin:'energy', price:5000, unit:'款' };
  var MIEPU_CASUAL = { id:'miepuCasualSet', name:'咩扑休闲装', icon:'miepu-casual-set', coin:'g_core', price:10, saleEnd:WINTER_SALE_END, parts:[
    { id:'miepuGlasses', slot:'face', name:'咩扑眼镜', icon:'miepu-glasses' },
    { id:'miepuPinkCap', slot:'head', name:'咩扑百搭小粉帽', icon:'miepu-pink-cap' },
    { id:'miepuStripedTop', slot:'top', name:'咩扑条纹上衣', icon:'miepu-striped-top' },
    { id:'miepuGrayJeans', slot:'pants', name:'咩扑灰牛仔裤', icon:'miepu-gray-jeans' }
  ] };
  var LAOFUZI_SHIRT = { id:'laofuziShirt', slot:'top', name:'老夫子衬衫', icon:'laofuzi-shirt', coin:'energy', price:3000, scene:'tenerife_district' };
  var DIVE_HELMET = { id:'diveHelmet', slot:'head', name:'潜水头盔', icon:'dive-helmet', thumb:'dive' };
  var THREEGO = { id:'threegoSet', name:'Threego套装', icon:'threego-set', coin:'g_core', price:10, parts:[
    { id:'threegoHair', slot:'hair', name:'Threego的发型', icon:'threego-hair' },
    { id:'threegoTop', slot:'top', name:'Threego的上衣', icon:'threego-top' },
    { id:'threegoSkirt', slot:'pants', name:'Threego的裙子', icon:'threego-skirt' },
    { id:'threegoSocks', slot:'socks', name:'Threego的袜子', icon:'threego-socks' },
    { id:'threegoShoes', slot:'shoes', name:'Threego的鞋子', icon:'threego-shoes' }
  ] };
  var VENICE_SHIRT = { id:'veniceShirt', slot:'top', name:'最尊贵的威尼斯共和国T恤', icon:'venice-shirt', coin:'energy', price:5000 };
  var DOGE_GLASSES = { id:'dogeGlasses', slot:'face', name:'总督墨镜', icon:'doge-glasses', coin:'energy', price:5000, unit:'副' };
  var CUCU = { id:'cucuSet', name:'Cucu套装', icon:'cucu-set', coin:'g_core', price:10, saleEnd:WINTER_SALE_END, parts:[
    { id:'cucuJacket', slot:'top', name:'保暖的黄瓜冲锋衣', icon:'cucu-jacket' },
    { id:'cucuPants', slot:'pants', name:'不能徒步的白裤子', icon:'cucu-pants' },
    { id:'cucuBag', slot:'accessory', name:'Cucu小包', icon:'cucu-bag' }
  ] };
  var RED_MONT = { id:'redMontShoes', slot:'shoes', name:'红色牛尉', icon:'red-mont-shoes', coin:'g_core', price:5, unit:'双', saleEnd:WINTER_SALE_END };
  var LIMITED = [MIEPU_HAT, MIEPU_COAT, MIEPU_CASUAL, CUCU, RED_MONT], STANDARD = [THREEGO, VENICE_SHIRT, DOGE_GLASSES, MIEPU_HAIR];
  var SHOP = LIMITED.concat(STANDARD, LAOFUZI_SHIRT);
  var SHOP_PARTS = SHOP.reduce(function (items, offer) { return items.concat(offer.parts || offer); }, []);
  var ITEMS = MONT.concat(SHOP_PARTS, GRADUATION, DIVE_HELMET);
  var SLOTS = {
    head:'头部', hair:'发型', face:'面饰', top:'上衣', waist:'腰部', pants:'裤子', socks:'袜子',
    shoes:'鞋子', background:'背景', accessory:'配饰'
  };
  var STARTER = {
    head:{ id:'schoolCap', name:'省实验帽子', icon:'cap' },
    hair:{ id:'basicHair', name:'基础发型', icon:'hair' },
    top:{ id:'schoolShirt', name:'省实验上衣', icon:'shirt' },
    pants:{ id:'schoolShorts', name:'省实验裤子', icon:'shorts' },
    socks:{ id:'schoolSocks', name:'省实验袜子', icon:'socks' },
    shoes:{ id:'schoolShoes', name:'省实验鞋子', icon:'shoes' }
  };
  function owns(a, id) {
    // 已经读完「远航」的存档也可穿戴，无需重新领奖。
    if (id === DIVE_HELMET.id) return STY.done(a, 'kb1');
    return !!a.wardrobeFound && a.wardrobeFound[id] === true;
  }
  function grant(a, items) {
    if (!a.wardrobeFound || typeof a.wardrobeFound !== 'object' || Array.isArray(a.wardrobeFound)) a.wardrobeFound = {};
    items.forEach(function (item) { a.wardrobeFound[item.id] = true; });
  }
  function montComplete(a) {
    return MONT.every(function (item) { return owns(a, item.id); });
  }
  function offer(k) { return SHOP.find(function (item) { return item.id === k; }); }
  function offerForPart(id) {
    return SHOP.find(function (item) { return item.id === id || (item.parts || []).some(function (part) { return part.id === id; }); });
  }
  function onSale(product, now) { return !product.saleEnd || now < product.saleEnd; }
  function limitedShop(now) {
    return LIMITED.filter(function (item) { return onSale(item, now); });
  }
  function shopOwned(a, product) {
    return (product.parts || [product]).every(function (item) { return owns(a, item.id); });
  }
  function graduated(a) { return GRADUATION.every(function (item) { return owns(a, item.id); }); }
  function photoOutfit(a, choices) {
    var picked = {}, pref = choices || {};
    Object.keys(SLOTS).forEach(function (slot) {
      if (slot === 'background') return;
      var id = pref[slot];
      if (id === null && slot !== 'hair' || STARTER[slot] && STARTER[slot].id === id ||
          ITEMS.some(function (item) { return item.slot === slot && item.id === id && owns(a, id); })) picked[slot] = id;
    });
    return picked;
  }
  function photoMons(a, ids) {
    if (!Array.isArray(ids) || ids.length > 3 || new Set(ids).size !== ids.length) return null;
    var picks = ids.map(function (u) {
      var m = Number.isSafeInteger(u) && ACC.mon(a, u);
      if (!m || !SPMAP[m.sid]) return null;
      var f = ACC.form(m);
      return f.img ? { u:m.u, name:f.name, img:f.img, stage:f.stage } : null;
    });
    return picks.every(Boolean) ? picks : null;
  }
  function outfit(a) {
    var pref = a.outfit || {}, out = {};
    Object.keys(SLOTS).forEach(function (slot) {
      if (slot !== 'hair' && slot !== 'background' && pref[slot] === null) out[slot] = null;
    });
    ITEMS.forEach(function (item) { if (pref[item.slot] === item.id && owns(a, item.id)) out[item.slot] = item.id; });
    var background = STY.chapterBackground(a);
    if (background) out.background = background;
    return out;
  }
  TX.add('wardrobe', function (a, args, env) {
    if (args.a === 'graduate') {
      if (!a.introDone || !Object.prototype.hasOwnProperty.call(PHOTO_BACKDROPS, args.backdrop)) return { ok:false, err:'请先在 BS 完成毕业照。' };
      if (graduated(a)) return { ok:true, again:true };
      if (!photoMons(a, args.mons)) return { ok:false, err:'毕业照最多可带 3 只自己的精灵。' };
      grant(a, GRADUATION);
      return { ok:true };
    }
    if (args.a === 'buy') {
      var product = offer(args.k);
      if (!a.introDone || !product || args.n !== 1) return { ok:false, err:'购买请求不正确。' };
      if (product.scene && args.scene !== product.scene) return { ok:false, err:'请到海岛街区的 Supermercado 购买。' };
      if (!onSale(product, env.now)) return { ok:false, err:product.name + '已结束售卖。' };
      if (shopOwned(a, product)) return { ok:false, err:'你已拥有' + product.name + '。' };
      var energy = product.coin === 'energy', balance = Number(energy ? a.energy : a.items && a.items[product.coin]);
      if (!isFinite(balance) || balance < product.price) return { ok:false, err:(energy ? '能量' : '圣晶石') + '不足。' };
      grant(a, product.parts || [product]);
      if (energy) a.energy = balance - product.price;
      else a.items[product.coin] = balance - product.price;
      return { ok:true };
    }
    if (!a.introDone || args.a !== 'pickSet' || args.scene !== MONT_SCENE) return { ok:false, err:'这里没有这套装扮。' };
    if (montComplete(a)) return { ok:true, again:true };
    grant(a, MONT);
    return { ok:true };
  });
  return { MONT:MONT, MONT_SCENE:MONT_SCENE, MIEPU_HAT:MIEPU_HAT, DIVE_HELMET:DIVE_HELMET, THREEGO:THREEGO, LAOFUZI_SHIRT:LAOFUZI_SHIRT,
    ITEMS:ITEMS, SLOTS:SLOTS, STARTER:STARTER, STANDARD:STANDARD, SHOP_PARTS:SHOP_PARTS, GRADUATION:GRADUATION,
    PHOTO_SCENE:PHOTO_SCENE, PHOTO_BACKDROPS:PHOTO_BACKDROPS, PHOTO_UNIFORM:PHOTO_UNIFORM,
    graduated:graduated, photoOutfit:photoOutfit, photoMons:photoMons, offer:offer, offerForPart:offerForPart, onSale:onSale, limitedShop:limitedShop,
    shopOwned:shopOwned, owns:owns, montComplete:montComplete, outfit:outfit };
})();
