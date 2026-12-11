/* 装扮由交易或剧情进度解锁，名片只投影已拥有且选中的部件。 */
var WARDROBE = (function () {
  'use strict';
  var MONT = [
    { id:'montShirt', slot:'top', name:'牛尉的上衣', icon:'mont-top' },
    { id:'montPants', slot:'pants', name:'牛尉的裤子', icon:'mont-pants' },
    { id:'montShoes', slot:'shoes', name:'牛尉的鞋子', icon:'mont-shoes' }
  ];
  var MONT_SCENE = 'edinburgh_the_mont';
  var WINTER_SALE_END = Date.UTC(2027, 0, 30, 16); // 北京时间 2027 年 1 月 31 日零点下架
  var MIEPU_HAT = { id:'miepuHat', slot:'head', name:'咩扑帽子', icon:'miepu-hat', coin:'energy', price:5000, saleEnd:WINTER_SALE_END };
  var MIEPU_COAT = { id:'miepuCoat', slot:'top', name:'咩扑大衣', icon:'miepu-coat', coin:'energy', price:5000, saleEnd:WINTER_SALE_END };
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
  var LIMITED = [MIEPU_HAT, MIEPU_COAT, CUCU, RED_MONT], STANDARD = [THREEGO, VENICE_SHIRT, DOGE_GLASSES];
  var SHOP = LIMITED.concat(STANDARD, LAOFUZI_SHIRT);
  var SHOP_PARTS = SHOP.reduce(function (items, offer) { return items.concat(offer.parts || offer); }, []);
  var ITEMS = MONT.concat(SHOP_PARTS, DIVE_HELMET);
  var SLOTS = {
    head:'头部', hair:'发型', face:'面饰', top:'上衣', waist:'腰部', pants:'裤子', socks:'袜子',
    shoes:'鞋子', background:'背景', accessory:'配饰'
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
  function onSale(product, now) { return !product.saleEnd || now < product.saleEnd; }
  function limitedShop(now) {
    return LIMITED.filter(function (item) { return onSale(item, now); });
  }
  function shopOwned(a, product) {
    return (product.parts || [product]).every(function (item) { return owns(a, item.id); });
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
    ITEMS:ITEMS, SLOTS:SLOTS, STANDARD:STANDARD, SHOP_PARTS:SHOP_PARTS, offer:offer, onSale:onSale, limitedShop:limitedShop,
    shopOwned:shopOwned, owns:owns, montComplete:montComplete, outfit:outfit };
})();
