/* 装扮由交易或剧情进度解锁，名片只投影已拥有且选中的部件。 */
var WARDROBE = (function () {
  'use strict';
  var MONT = [
    { id:'montShirt', slot:'top', name:'牛尉的上衣', icon:'mont-top' },
    { id:'montPants', slot:'pants', name:'牛尉的裤子', icon:'mont-pants' },
    { id:'montShoes', slot:'shoes', name:'牛尉的鞋子', icon:'mont-shoes' }
  ];
  var MONT_SCENE = 'edinburgh_the_mont';
  var MIEPU_HAT = { id:'miepuHat', slot:'head', name:'咩扑帽子', icon:'miepu-hat', price:5000,
    saleEnd:Date.UTC(2026, 11, 16, 16) }; // 北京时间 12 月 17 日零点下架
  var DIVE_HELMET = { id:'diveHelmet', slot:'head', name:'潜水头盔', icon:'dive-helmet', thumb:'dive' };
  var ITEMS = MONT.concat(MIEPU_HAT, DIVE_HELMET);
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
  function outfit(a) {
    var pref = a.outfit || {}, out = {};
    ['head', 'socks'].forEach(function (slot) { if (pref[slot] === null) out[slot] = null; });
    ITEMS.forEach(function (item) { if (pref[item.slot] === item.id && owns(a, item.id)) out[item.slot] = item.id; });
    var background = STY.chapterBackground(a);
    if (background) out.background = background;
    return out;
  }
  TX.add('wardrobe', function (a, args, env) {
    if (args.a === 'buy') {
      var hat = MIEPU_HAT, energy = Number(a.energy);
      if (!a.introDone || args.k !== hat.id || args.n !== 1) return { ok:false, err:'购买请求不正确。' };
      if (env.now >= hat.saleEnd) return { ok:false, err:'咩扑帽子已结束售卖。' };
      if (owns(a, hat.id)) return { ok:false, err:'每个账号限购 1 个，你已拥有咩扑帽子。' };
      if (!isFinite(energy) || energy < hat.price) return { ok:false, err:'能量不足。' };
      grant(a, [hat]);
      a.energy = energy - hat.price;
      return { ok:true };
    }
    if (!a.introDone || args.a !== 'pickSet' || args.scene !== MONT_SCENE) return { ok:false, err:'这里没有这套装扮。' };
    if (montComplete(a)) return { ok:true, again:true };
    grant(a, MONT);
    return { ok:true };
  });
  return { MONT:MONT, MONT_SCENE:MONT_SCENE, MIEPU_HAT:MIEPU_HAT, DIVE_HELMET:DIVE_HELMET, ITEMS:ITEMS,
    owns:owns, montComplete:montComplete, outfit:outfit };
})();
