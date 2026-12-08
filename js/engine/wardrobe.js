/* 装扮奖励由场景拾取交易保存，名片只投影已拥有且选中的部件。 */
var WARDROBE = (function () {
  'use strict';
  var MONT = [
    { id:'montShirt', slot:'top', name:'牛尉的上衣', icon:'mont-top' },
    { id:'montPants', slot:'pants', name:'牛尉的裤子', icon:'mont-pants' },
    { id:'montShoes', slot:'shoes', name:'牛尉的鞋子', icon:'mont-shoes' }
  ];
  var MONT_SCENE = 'edinburgh_the_mont';
  function owns(a, id) { return !!a.wardrobeFound && a.wardrobeFound[id] === true; }
  function montComplete(a) {
    return MONT.every(function (item) { return owns(a, item.id); });
  }
  function outfit(a) {
    var pref = a.outfit || {}, out = {};
    ['head', 'socks'].forEach(function (slot) { if (pref[slot] === null) out[slot] = null; });
    MONT.forEach(function (item) { if (pref[item.slot] === item.id && owns(a, item.id)) out[item.slot] = item.id; });
    var background = STY.chapterBackground(a);
    if (background) out.background = background;
    return out;
  }
  TX.add('wardrobe', function (a, args) {
    if (!a.introDone || args.a !== 'pickSet' || args.scene !== MONT_SCENE) return { ok:false, err:'这里没有这套装扮。' };
    if (montComplete(a)) return { ok:true, again:true };
    if (!a.wardrobeFound || typeof a.wardrobeFound !== 'object' || Array.isArray(a.wardrobeFound)) a.wardrobeFound = {};
    MONT.forEach(function (item) { a.wardrobeFound[item.id] = true; });
    return { ok:true };
  });
  return { MONT:MONT, MONT_SCENE:MONT_SCENE, owns:owns, montComplete:montComplete, outfit:outfit };
})();
