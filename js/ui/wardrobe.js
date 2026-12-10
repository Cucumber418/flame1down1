/* 储存和名片共用玩家提供的全身立绘。 */
var HSWARDROBE = (function () {
  'use strict';
  var esc = HSUI.esc, root = 'images/wardrobe/';
  var slots = [
    { key:'head', name:'头部', item:{ id:'schoolCap', name:'省实验帽子', icon:'cap' } },
    { key:'hair', name:'发型', fixed:true, item:{ id:'basicHair', name:'基础发型', icon:'hair' } },
    { key:'face', name:'面饰' },
    { key:'top', name:'上衣', fixed:true, item:{ id:'schoolShirt', name:'省实验上衣', icon:'shirt' } },
    { key:'waist', name:'腰部' },
    { key:'pants', name:'裤子', fixed:true, item:{ id:'schoolShorts', name:'省实验裤子', icon:'shorts' } },
    { key:'socks', name:'袜子', item:{ id:'schoolSocks', name:'省实验袜子', icon:'socks' } },
    { key:'shoes', name:'鞋子', fixed:true, item:{ id:'schoolShoes', name:'省实验鞋子', icon:'shoes' } },
    { key:'background', name:'背景' },
    { key:'accessory', name:'配饰' }
  ];
  var selected = slots[0];
  function worn(a, slot) {
    if (slot.key === 'background') return STY.chapterBackground(a);
    if (!slot.item) return '';
    var pref = (a.outfit || {})[slot.key];
    if (pref && choices(a, slot).some(function (item) { return item.id === pref; })) return pref;
    return slot.fixed || pref !== null ? slot.item.id : '';
  }
  function figureHTML(a, preferences) {
    preferences = preferences || {};
    var gender = a.gender === 'f' ? 'f' : 'm';
    var montPants = preferences.pants === 'montPants', montTop = preferences.top === 'montShirt';
    var miepuCoat = preferences.top === 'miepuCoat';
    var blueShirt = preferences.top === WARDROBE.LAOFUZI_SHIRT.id;
    var hair = preferences.hair === 'threegoHair', top = preferences.top === 'threegoTop';
    var skirt = preferences.pants === 'threegoSkirt', socks = preferences.socks === 'threegoSocks';
    var shoes = preferences.shoes === 'threegoShoes', schoolCap = hair && preferences.head === undefined;
    var extendSchoolSocks = shoes && !socks && preferences.socks !== null && !montPants;
    var hat = WARDROBE.ITEMS.find(function (item) { return item.slot === 'head' && item.id === preferences.head; });
    var figure = 'full-' + gender +
      (hair || hat || preferences.head === null ? '-no-cap' : '') + (socks || preferences.socks === null ? '-no-socks' : '');
    var figureSrc = root + figure + '.webp';
    function garment(asset, cls) {
      return '<img class="wardrobe-garment ' + (cls || asset) + '" src="' + root + asset + '.webp" alt="" draggable="false">';
    }
    var clothes = socks ? garment('threego-socks') : '';
    if (shoes) clothes += garment('threego-shoes');
    else if (preferences.shoes === 'montShoes') clothes += garment('mont-shoes');
    else if (socks) clothes += garment('threego-school-shoes');
    if (montPants) clothes += garment('mont-pants');
    if (skirt) clothes += garment(top ? 'threego-skirt' : 'threego-skirt-full');
    if (top) {
      if (!skirt && !montPants) clothes += garment('threego-shorts-waist-' + gender);
      if (gender === 'm') clothes += garment('threego-neck-m');
      clothes += garment('threego-top');
    } else if (miepuCoat) {
      clothes += garment(gender === 'm' ? 'miepu-coat-m' : 'miepu-coat', 'miepu-coat miepu-coat-' + gender);
    } else if (blueShirt) {
      clothes += garment('laofuzi-shirt-' + gender);
    } else if (montTop) {
      clothes += garment('mont-top');
    } else if (montPants) {
      clothes += garment('school-shirt-hem-' + gender, 'school-shirt-hem');
    }
    if (hair) clothes += garment('threego-hair');
    else if (montTop) clothes += garment(figure, 'wardrobe-head wardrobe-head-' + gender);
    if (schoolCap) clothes += garment('threego-school-cap-' + gender, 'wardrobe-headwear threego-school-cap-' + gender);
    if (hat) clothes += garment(hat.icon, 'wardrobe-headwear ' + hat.icon + ' ' + hat.icon + '-' + gender);
    var layers = [montPants && 'in-mont-pants', montTop && 'in-mont-top', miepuCoat && 'in-miepu-coat', blueShirt && 'in-laofuzi-shirt', hair && 'in-threego-hair',
      top && 'in-threego-top', skirt && 'in-threego-skirt', shoes && 'in-threego-shoes',
      extendSchoolSocks && 'in-school-socks-threego-shoes'].filter(Boolean).join(' ');
    return '<div class="wardrobe-avatar"><div class="wardrobe-figure' +
      ' wardrobe-figure-' + gender + (layers ? ' ' + layers : '') +
      '"><div class="wardrobe-underlay">' + (extendSchoolSocks ? '<span class="school-sock-extension" aria-hidden="true"></span>' : '') +
      '<img class="wardrobe-body" src="' + figureSrc + '" alt="" draggable="false"></div>' +
      clothes + '</div></div>';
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
    if (!slot.item) return [];
    return [slot.item].concat(WARDROBE.ITEMS.filter(function (item) { return item.slot === slot.key && WARDROBE.owns(a, item.id); }));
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
        if (item && item.id === 'threegoSkirt') srcs.push(root + 'threego-skirt-cut.webp');
        if (item && item.id === WARDROBE.LAOFUZI_SHIRT.id) srcs.push(root + 'laofuzi-shirt-cut-' + (a.gender === 'f' ? 'f' : 'm') + '.webp');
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
  return { preview:preview, figureHTML:figureHTML, chooser:chooser, images:images, selectSlot:selectSlot, click:click };
})();
