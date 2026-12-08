/* 默认预览使用玩家提供的完整立绘。穿脱时仅替换同一画布上的对应区域。 */
var HSWARDROBE = (function () {
  'use strict';
  var esc = HSUI.esc, root = 'images/wardrobe/';
  var slots = [
    { key:'head', name:'头部', item:{ id:'schoolCap', name:'省实验帽子', icon:'cap' } },
    { key:'hair', name:'发型', fixed:true, item:{ id:'basicHair', name:'基础发型', icon:'hair' } },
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
    return slot.fixed || pref !== null ? slot.item.id : '';
  }
  function outfit(a) {
    var wornSlots = {};
    slots.forEach(function (slot) { wornSlots[slot.key] = worn(a, slot); });
    var figure = a.gender === 'f' ? 'full-f' : 'full-m', patches = [];
    if (!wornSlots.head) patches.push({ src:figure + '-no-cap', from:0, to:232 });
    if (!wornSlots.pants) patches.push({ src:figure + '-base-shorts', from:365, to:530 });
    if (!wornSlots.shoes || !wornSlots.socks) {
      var feet = wornSlots.shoes ? 'shoes-only' : wornSlots.socks ? 'socks-only' : 'bare-feet';
      patches.push({ src:'full-' + feet, from:692, to:788 });
    }
    function image(src, style) {
      return '<img src="' + root + src + '.webp" data-outfit-layer="' + src + '" alt="" draggable="false"' + (style || '') + '>';
    }
    if (!patches.length) return image(figure);
    // 接缝处保留少许重叠，防止缩放立绘时产生透光细线。
    var mask = ['#000 0%'];
    patches.forEach(function (patch) {
      var from = (patch.from ? patch.from + 3 : 0) / 788 * 100 + '%';
      var to = (patch.to === 788 ? 788 : patch.to - 2) / 788 * 100 + '%';
      mask.push('#000 ' + from, 'transparent ' + from, 'transparent ' + to, '#000 ' + to);
    });
    mask.push('#000 100%');
    return image(figure, ' style="mask-image:linear-gradient(to bottom,' + mask.join(',') + ')"') +
      patches.map(function (patch) {
        var trim = patch.src === 'full-bare-feet' ? ' style="clip-path:inset(' + ((patch.from + 1.5) / 788 * 100) + '% 0 0)"' : '';
        return image(patch.src, trim);
      }).join('');
  }
  function html(a) {
    var item = selected.item, current = worn(a, selected);
    var itemCard = item ? '<button type="button" class="ib-it wardrobe-item' + (current ? ' sel' : '') +
      '" data-wear-item="' + item.id + '" aria-pressed="' + Boolean(current) + '"><span class="ib-ic"><img class="it-ic" src="' +
      root + 'icon-' + item.icon + '.webp" alt=""></span><b>' + item.name + '</b>' + (current ? '<small>已穿戴</small>' : '') + '</button>' : '';
    var remove = item && !selected.fixed ? '<button type="button" class="ib-it wardrobe-item' + (!current ? ' sel' : '') +
      '" data-wear-item="" aria-pressed="' + !current + '"><span class="ib-ic wardrobe-empty-icon" aria-hidden="true">—</span><b>不穿戴</b></button>' : '';
    return '<div class="wardrobe-page"><figure class="wardrobe-preview">' +
      '<div class="wardrobe-scene" role="img" aria-label="' + esc(a.name) + '的装扮预览"><div class="wardrobe-avatar"><div class="wardrobe-figure">' +
      outfit(a) + '</div></div></div>' +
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
    if (id ? id !== selected.item.id : selected.fixed) return false;
    if (id !== worn(a, selected)) {
      if (!a.outfit || typeof a.outfit !== 'object' || Array.isArray(a.outfit)) a.outfit = {};
      a.outfit[selected.key] = id || null;
      save();
    }
    return true;
  }
  return { html:html, click:click };
})();
