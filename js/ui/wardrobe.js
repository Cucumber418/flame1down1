/* 储存箱里的装扮。所有立绘图层都使用相同的画布与锚点。 */
var HSWARDROBE = (function () {
  'use strict';
  var esc = HSUI.esc, root = 'images/wardrobe/';
  var slots = [
    { key:'head', name:'头部', item:{ id:'schoolCap', name:'省实验帽子', icon:'cap' } },
    { key:'hair', name:'发型', item:{ id:'basicHair', name:'基础发型', icon:'hair' } },
    { key:'face', name:'面饰' },
    { key:'top', name:'上衣' },
    { key:'waist', name:'腰部' },
    { key:'pants', name:'裤子', item:{ id:'schoolShorts', name:'省实验裤子', icon:'shorts' } },
    { key:'socks', name:'袜子', item:{ id:'schoolSocks', name:'省实验袜子', icon:'socks' } },
    { key:'shoes', name:'鞋子', item:{ id:'schoolShoes', name:'省实验鞋子', icon:'shoes' } },
    { key:'background', name:'背景' },
    { key:'accessory', name:'配饰' }
  ];
  var selected = slots[0];
  function worn(a, slot) {
    if (!slot.item) return '';
    var pref = a.outfit && a.outfit[slot.key];
    return pref !== null ? slot.item.id : '';
  }
  function outfit(a) {
    var wornSlots = {};
    slots.forEach(function (slot) { wornSlots[slot.key] = worn(a, slot); });
    var layers = [];
    if (wornSlots.hair && a.gender === 'f') layers.push('hair-back-f');
    layers.push('base');
    if (wornSlots.socks) layers.push('white-socks');
    if (wornSlots.pants) layers.push('school-shorts');
    if (wornSlots.shoes) layers.push('white-trainers');
    if (wornSlots.hair) layers.push(a.gender === 'f' ? 'hair-f' : 'hair-m');
    if (wornSlots.head) layers.push('school-cap');
    return layers.map(function (src) {
      return '<img src="' + root + src + '.webp" data-outfit-layer="' + src + '" alt="" draggable="false">';
    }).join('');
  }
  function html(a) {
    var item = selected.item, current = worn(a, selected);
    var itemCard = item ? '<button type="button" class="ib-it wardrobe-item' + (current ? ' sel' : '') +
      '" data-wear-item="' + item.id + '" aria-pressed="' + Boolean(current) + '"><span class="ib-ic"><img class="it-ic" src="' +
      root + 'icon-' + item.icon + '.webp" alt=""></span><b>' + item.name + '</b>' + (current ? '<small>已穿戴</small>' : '') + '</button>' : '';
    var remove = item ? '<button type="button" class="ib-it wardrobe-item' + (!current ? ' sel' : '') +
      '" data-wear-item="" aria-pressed="' + !current + '"><span class="ib-ic wardrobe-empty-icon" aria-hidden="true">—</span><b>不穿戴</b></button>' : '';
    return '<div class="wardrobe-page"><figure class="wardrobe-preview">' +
      '<div class="wardrobe-scene" role="img" aria-label="' + esc(a.name) + '的装扮预览"><div class="wardrobe-avatar">' + outfit(a) + '</div></div>' +
      '<figcaption>' + esc(a.name) + '</figcaption></figure><section class="itembox wardrobe-closet" aria-label="装扮衣柜">' +
      '<nav class="wardrobe-slots" aria-label="装扮部位">' + slots.map(function (s) {
        return '<button type="button" class="ib-tab' + (selected === s ? ' on' : '') + '" data-wear-slot="' + s.key +
          '" aria-pressed="' + (selected === s) + '">' + s.name + '</button>';
      }).join('') + '</nav><div class="wardrobe-items"><h3>' + selected.name + '</h3>' +
      (item ? '<div class="wardrobe-grid">' + itemCard + remove + '</div>' : '<p class="hint">这个部位还没有装扮。</p>') + '</div></section></div>';
  }
  function click(a, button, save) {
    if (button.dataset.wearSlot) {
      var slot = slots.find(function (s) { return s.key === button.dataset.wearSlot; });
      if (!slot) return false;
      selected = slot;
      return true;
    }
    if (!button.hasAttribute('data-wear-item') || !selected.item) return false;
    var id = button.dataset.wearItem;
    if (id && id !== selected.item.id) return false;
    if (id !== worn(a, selected)) {
      if (!a.outfit || typeof a.outfit !== 'object' || Array.isArray(a.outfit)) a.outfit = {};
      a.outfit[selected.key] = id || null;
      save();
    }
    return true;
  }
  return { html:html, click:click };
})();
