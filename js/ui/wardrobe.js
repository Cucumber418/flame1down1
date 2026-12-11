/* 储存和名片共用玩家提供的全身立绘。 */
var HSWARDROBE = (function () {
  'use strict';
  var esc = HSUI.esc, root = 'images/wardrobe/';
  var starter = WARDROBE.STARTER;
  var slots = Object.keys(WARDROBE.SLOTS).map(function (key) {
    return { key:key, name:WARDROBE.SLOTS[key], item:starter[key], fixed:key === 'hair' };
  });
  var assets = {
    schoolShirt:'school-shirt', schoolShorts:'school-shorts', schoolShoes:'school-shoes', veniceShirt:'venice-shirt',
    dogeGlasses:'doge-glasses', cucuJacket:'cucu-jacket', cucuPants:'cucu-pants', cucuBag:'cucu-bag',
    redMontShoes:'red-mont-shoes', graduationGown:'graduation-gown', graduationCap:'graduation-cap',
    miepuHair:'miepu-hair', threegoHair:'threego-hair-layer', miepuGlasses:'miepu-glasses', miepuPinkCap:'miepu-pink-cap',
    miepuStripedTop:'miepu-striped-top', miepuGrayJeans:'miepu-gray-jeans'
  };
  var legacyAssets = {
    montShirt:'mont-top', montPants:'mont-pants', montShoes:'mont-shoes', threegoTop:'threego-top',
    threegoShoes:'threego-shoes', threegoSocks:'threego-socks'
  };
  var selected = slots[0];
  function worn(a, slot) {
    if (slot.key === 'background') return STY.chapterBackground(a);
    var pref = WARDROBE.outfit(a)[slot.key];
    return pref === undefined ? (slot.item && slot.item.id || '') : pref || '';
  }
  function figureHTML(a, preferences) {
    var gender = a.gender === 'f' ? 'f' : 'm', pref = preferences || {};
    function chosen(slot) {
      return pref[slot] === undefined ? starter[slot] && starter[slot].id : pref[slot];
    }
    var head = chosen('head'), hair = chosen('hair'), top = chosen('top'), pants = chosen('pants');
    var socks = chosen('socks'), shoes = chosen('shoes');
    var hood = top === 'cucuJacket';
    function layer(asset, legacy, cls) {
      var image = '<img class="wardrobe-garment ' + (cls || asset) + '" src="' + root + asset + '.webp" alt="" draggable="false">';
      return legacy ? '<span class="wardrobe-legacy">' + image + '</span>' : image;
    }
    function piece(id, asset) {
      if (asset) return layer(asset, true);
      if (Object.prototype.hasOwnProperty.call(assets, id)) return layer(assets[id], false);
      return Object.prototype.hasOwnProperty.call(legacyAssets, id) ? layer(legacyAssets[id], true) : '';
    }
    var body = 'body-bald';
    var hairLayer = piece(hair) || layer('basic-hair-' + gender, false);
    if (hair === 'threegoHair') hairLayer = layer('threego-face-detail', false) + hairLayer;
    var clothes = (socks === 'schoolSocks' ? layer('school-socks-' + gender, false) : piece(socks)) + piece(shoes);
    clothes += piece(pants, pants === 'threegoSkirt' ? (top === 'threegoTop' ? 'threego-skirt' : 'threego-skirt-full') : null);
    if (hood) clothes += hairLayer;
    if (top === 'threegoTop' && gender === 'm') clothes += layer('threego-neck-m', true);
    if (top === 'miepuCoat') clothes += layer(gender === 'm' ? 'miepu-coat-m' : 'miepu-coat', true, 'miepu-coat miepu-coat-' + gender);
    else clothes += piece(top, top === WARDROBE.LAOFUZI_SHIRT.id ? 'laofuzi-shirt-' + gender : null);
    if (top === 'montShirt') clothes += layer(body, false, 'wardrobe-head-front');
    if (!hood) clothes += hairLayer;
    clothes += piece(chosen('accessory')) + piece(chosen('face'));
    if (head === 'schoolCap' && !hood) {
      clothes += layer('threego-school-cap-' + gender, true);
    } else if (head && head !== 'schoolCap') {
      var hat = WARDROBE.ITEMS.find(function (item) { return item.slot === 'head' && item.id === head; });
      if (hat) clothes += piece(head) || layer(hat.icon, true, hat.icon + ' ' + hat.icon + '-' + gender);
    }
    return '<div class="wardrobe-avatar"><div class="wardrobe-figure wardrobe-figure-' + gender +
      '"><img class="wardrobe-body" src="' + root + body +
      '.webp" alt="" draggable="false">' + clothes + '</div></div>';
  }
  function preview(a, preferences, showName) {
    var background = preferences && preferences.background;
    var backdrop = background && BG[background] ? '<img class="wardrobe-backdrop" src="' + esc(BG[background]) + '" alt="">' : '';
    return '<figure class="wardrobe-preview"><div class="wardrobe-scene" role="img" aria-label="' + esc(a.name) +
      '的全身装扮">' + backdrop + figureHTML(a, preferences) + '</div>' +
      (showName ? '<figcaption>' + esc(a.name) + '</figcaption>' : '') + '</figure>';
  }
  function choices(a, slot) {
    if (slot.key === 'background') return STY.chapterBackgrounds(a);
    return (slot.item ? [slot.item] : []).concat(WARDROBE.ITEMS.filter(function (item) { return item.slot === slot.key && WARDROBE.owns(a, item.id); }));
  }
  function icon(item, slot) {
    return slot.key === 'background' ? BG[item.id] : item.thumb ? ITEM_IMG[item.thumb] : root + 'icon-' + item.icon + '.webp';
  }
  function images(a) {
    var srcs = [], preferences = WARDROBE.outfit(a);
    slots.forEach(function (slot) {
      var items = choices(a, slot);
      if (items.length && !slot.fixed && slot.key !== 'background') items.push(null);
      items.forEach(function (item) {
        if (item) srcs.push(icon(item, slot));
        if (slot.key === 'background') return;
        var outfit = Object.assign({}, preferences); outfit[slot.key] = item ? item.id : null;
        var template = document.createElement('template'); template.innerHTML = figureHTML(a, outfit);
        template.content.querySelectorAll('img').forEach(function (img) { srcs.push(img.getAttribute('src')); });
      });
    });
    return srcs;
  }
  function chooser(a) {
    var items = choices(a, selected), current = worn(a, selected), backgrounds = selected.key === 'background';
    var cards = items.map(function (item) {
      var on = current === item.id;
      var src = icon(item, selected);
      return '<button type="button" class="ib-it wardrobe-item' + (on ? ' sel' : '') +
        '" data-wear-item="' + item.id + '" aria-pressed="' + on + '"><span class="ib-ic"><img class="it-ic" src="' +
        esc(src) + '" alt=""></span><b>' + esc(item.name) + '</b>' + (on ? '<small>已装备</small>' : '') + '</button>';
    }).join('');
    if (items.length && !selected.fixed) cards += '<button type="button" class="ib-it wardrobe-item' + (!current ? ' sel' : '') +
      '" data-wear-item="" aria-pressed="' + !current + '"><span class="ib-ic wardrobe-empty-icon" aria-hidden="true">—</span><b>' +
      (backgrounds ? '默认背景' : '不穿戴') + '</b></button>';
    return '<nav class="wardrobe-slots" aria-label="装扮部位">' + slots.map(function (s) {
        return '<button type="button" class="ib-tab' + (selected === s ? ' on' : '') + '" data-wear-slot="' + s.key +
          '" aria-pressed="' + (selected === s) + '">' + s.name + '</button>';
      }).join('') + '</nav><div class="wardrobe-items"><h3>' + selected.name + '</h3>' +
      (cards ? '<div class="wardrobe-grid' + (backgrounds ? ' wardrobe-backgrounds' : '') + '">' + cards + '</div>' :
        '<p class="hint">' + (backgrounds ? '通关主线章节后可获得背景。' : '这个部位还没有装扮。') + '</p>') + '</div>';
  }
  function selectSlot(key) {
    var slot = slots.find(function (s) { return s.key === key; });
    if (!slot) return false;
    selected = slot;
    return true;
  }
  function click(a, button, save) {
    if (button.dataset.wearSlot) return selectSlot(button.dataset.wearSlot);
    if (!button.hasAttribute('data-wear-item')) return false;
    var items = choices(a, selected);
    if (!items.length) return false;
    var id = button.dataset.wearItem;
    if (id ? !items.some(function (item) { return item.id === id; }) : selected.fixed) return false;
    if (id !== worn(a, selected)) {
      if (!a.outfit || typeof a.outfit !== 'object' || Array.isArray(a.outfit)) a.outfit = {};
      a.outfit[selected.key] = id || null;
      save();
    }
    return true;
  }
  return { preview:preview, figureHTML:figureHTML, chooser:chooser, images:images, selectSlot:selectSlot, click:click,
    photoSlots:function (a) { return slots.filter(function (s) { return s.key !== 'background'; }).map(function (s) {
      return { key:s.key, name:s.name, fixed:s.fixed, choices:choices(a, s) };
    }).filter(function (s) { return s.choices.length; }); } };
})();
