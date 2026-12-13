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
      return '<div class="wardrobe-tile"><button type="button" class="ib-it wardrobe-item' + (on ? ' sel' : '') +
        '" data-wear-item="' + item.id + '" aria-pressed="' + on + '"><span class="ib-ic"><img class="it-ic" src="' +
        esc(src) + '" alt=""></span><b>' + esc(item.name) + '</b>' + (on ? '<small>已装备</small>' : '') + '</button>' +
        '<button type="button" class="wardrobe-item-info" data-wear-info="' + item.id + '" aria-haspopup="dialog" aria-label="查看' + esc(item.name) + '详情">ⓘ</button></div>';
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
  var outfitIntro = {
    schoolCap:'省实验校服配套的帽子。', basicHair:'新船员最初的发型。', schoolShirt:'省实验的校服上衣。', schoolShorts:'省实验的校服短裤。',
    schoolSocks:'普通的白色短袜。', schoolShoes:'适合日常走路的白色运动鞋。',
    montShirt:'牛尉留在家里的上衣。', montPants:'和牛尉上衣配套的长裤。', montShoes:'牛尉留在家里的鞋。', redMontShoes:'牛尉同款的红色鞋子。',
    miepuHat:'咩扑系列的帽子。', miepuCoat:'咩扑系列的长款大衣。', miepuHair:'咩扑系列的发型。',
    miepuGlasses:'咩扑休闲装搭配的眼镜。', miepuPinkCap:'咩扑休闲装的粉色便帽。', miepuStripedTop:'咩扑休闲装的条纹上衣。', miepuGrayJeans:'咩扑休闲装的灰色牛仔裤。',
    cucuJacket:'黄瓜配色的保暖冲锋衣。', cucuPants:'Cucu 套装里的休闲白裤子。', cucuBag:'Cucu 套装的随身小包。',
    threegoHair:'以 Threego 为原型的发型。', threegoTop:'Threego 套装里带袖子的上衣。', threegoSkirt:'Threego 的配套裙子。', threegoSocks:'Threego 的配套袜子。', threegoShoes:'Threego 的配套鞋子。',
    veniceShirt:'纪念最尊贵的威尼斯共和国的 T 恤。', dogeGlasses:'总督风格的墨镜。', laofuziShirt:'在特内里费可以买到的老夫子衬衫。',
    graduationCap:'拍毕业照时戴的学士帽。', graduationGown:'拍毕业照时穿的毕业袍。', diveHelmet:'带透明面罩的潜水头盔。',
    gate:'省实验中学的校门。', fl_beech:'芙罗拉星的山毛榉林。', kb_isle:'坎伯兰星的冥岛。'
  };
  function openInfo(a, opener) {
    var item = choices(a, selected).find(function (entry) { return entry.id === opener.dataset.wearInfo; });
    if (!item) return;
    var id = item.id, offer = WARDROBE.offerForPart(id), source;
    var chapter = STY.CHAPTERS.find(function (c) { return c.background && c.background.id === id; });
    if (chapter) source = '完成主线「' + chapter.n + '」。';
    else if (offer) source = (offer.scene ? '地球 · 特内里费 · 海岛街区的 Supermercado' : '荆门 · 物资仓储的商城') +
      '，花费 ' + offer.price.toLocaleString('zh-CN') + (offer.coin === 'energy' ? ' 能量' : ' 圣晶石') +
      (offer.parts ? '购买「' + offer.name + '」全套获得。' : '购买。') + (offer.saleEnd ? '限时售卖至北京时间 2027 年 1 月 31 日零点。' : '');
    else if (id === WARDROBE.DIVE_HELMET.id) source = '完成坎伯兰星主线「远航」。';
    else if (WARDROBE.MONT.indexOf(item) >= 0) source = '地球 · 爱丁堡 · 牛尉之家，拾取地上整摞衣物。';
    else if (WARDROBE.GRADUATION.indexOf(item) >= 0) source = '地球 · 爱丁堡 · BS，完成首次拍照后获得毕业套装。';
    else source = '创建角色时自动拥有。';
    var use = chapter ? '在储存箱设为玩家装扮背景，也会显示在名片中。' : '在储存箱的「' + selected.name + '」部位穿戴，也会显示在名片中。';
    if (id === WARDROBE.DIVE_HELMET.id) use += '在坎伯兰星的相关剧情中需穿戴潜水头盔。';
    var d = document.createElement('div'); d.className = 'soc-dlg ib-dialog';
    d.innerHTML = '<section class="soc-box ib-dialog-box" role="dialog" aria-modal="true" aria-label="' + esc(item.name) +
      '"><div class="ib-detail"><h4>' + esc(item.name) + '</h4>' + HSACC.itemInfoHTML({
        intro:outfitIntro[id], use:use, get:source
      }) + '</div><div class="soc-foot"><button type="button" class="btn primary">关闭</button></div></section>';
    var closer = d.querySelector('button');
    function close() { d.remove(); if (opener.isConnected) opener.focus({ preventScroll:true }); }
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target === closer) { e.stopPropagation(); close(); }
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') e.preventDefault();
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    document.getElementById('pg-items').appendChild(d); closer.focus({ preventScroll:true });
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
  return { preview:preview, figureHTML:figureHTML, chooser:chooser, images:images, selectSlot:selectSlot, click:click, openInfo:openInfo,
    photoSlots:function (a) { return slots.filter(function (s) { return s.key !== 'background'; }).map(function (s) {
      return { key:s.key, name:s.name, fixed:s.fixed, choices:choices(a, s) };
    }).filter(function (s) { return s.choices.length; }); } };
})();
