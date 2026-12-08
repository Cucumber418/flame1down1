/* 装扮奖励由场景拾取交易保存，名片只投影已拥有且选中的部件。 */
var WARDROBE = (function () {
  'use strict';
  var MONT = [
    { id:'montShirt', slot:'top', name:'牛尉的上衣', icon:'mont-top', x:35, y:76 },
    { id:'montPants', slot:'pants', name:'牛尉的裤子', icon:'mont-pants', x:62, y:81 },
    { id:'montShoes', slot:'shoes', name:'牛尉的鞋子', icon:'mont-shoes', x:48, y:89 }
  ];
  var MONT_SCENE = 'edinburgh_the_mont';
  function owns(a, id) { return !!a.wardrobeFound && a.wardrobeFound[id] === true; }
  function outfit(a) {
    var pref = a.outfit || {}, out = {};
    ['head', 'socks'].forEach(function (slot) { if (pref[slot] === null) out[slot] = null; });
    MONT.forEach(function (item) { if (pref[item.slot] === item.id && owns(a, item.id)) out[item.slot] = item.id; });
    var background = STY.chapterBackground(a);
    if (background) out.background = background;
    return out;
  }
  TX.add('wardrobe', function (a, args) {
    var item = MONT.find(function (part) { return part.id === args.id; });
    if (!a.introDone || args.a !== 'pick' || args.scene !== MONT_SCENE || !item) return { ok:false, err:'这里没有这件装扮。' };
    if (owns(a, item.id)) return { ok:true, again:true };
    if (!a.wardrobeFound || typeof a.wardrobeFound !== 'object' || Array.isArray(a.wardrobeFound)) a.wardrobeFound = {};
    a.wardrobeFound[item.id] = true;
    return { ok:true, id:item.id };
  });
  return { MONT:MONT, MONT_SCENE:MONT_SCENE, owns:owns, outfit:outfit };
})();
