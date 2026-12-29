/* 香巴辣火锅：场景入口、同桌菜单、桌面与结算。 */
var HSHOTPot = (function () {
  'use strict';
  var H = HOTPOT, A = HSACC, C = CLOUD;
  var dialog, opener, notice, room, invitations = [], online = [], panel = '', category = 0, zone = 0;
  var clockOffset = 0, snapshotAt = 0, busy = false, reading = false, lastRead = 0, seq = 0, selectedMenu = false;
  var board, boardPage = 0, loadingBoard = false, mealPending = false;
  var chatOpen = false, chatRoom = '';
  var waiterNoticeTimer;
  var drag, ignoreClick = 0;
  var boilBubbles = '<span class="hp-bubbles" aria-hidden="true">' + Array.from({length:10}, function () { return '<i></i>'; }).join('') + '</span>';
  var money = function () { return (A.acc().items || {}).hotpotPound || 0; };
  var approval = function () { return (A.acc().items || {}).hotpotApproval || 0; };
  var esc = function (s) { return HSUI.esc(String(s)); };
  function now() { return Date.now() + clockOffset; }
  function second(t) { return Math.max(0, Math.ceil(t / 1000)); }
  function clock(t) { var s = second(t); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function me() { return room && room.players.find(function (p) { return p.user === C.user(); }); }
  function host() { return room && C.user() === room.host; }
  function cooking() { return !!(dialog && panel === 'game' && room && room.phase === 'cooking'); }
  function meal() { var p = cooking() && me(); return p && p.eating; }
  function eating() { return cooking() && (mealPending || !!meal()); }
  function button(action, label, opts) {
    opts = opts || {};
    return '<button type="button" class="btn' + (opts.primary ? ' primary' : '') + '" data-hp="' + action + '"' +
      (opts.value == null ? '' : ' data-value="' + esc(opts.value) + '"') + (opts.disabled ? ' disabled' : '') +
      (opts.pressed == null ? '' : ' aria-pressed="' + opts.pressed + '"') + (opts.desc ? ' aria-label="' + esc(opts.desc) + '"' : '') + '>' + label + '</button>';
  }
  function alert(msg) {
    if (!dialog) { A.toast(msg); return; }
    dialog.querySelector('.hp-message').textContent = msg;
  }
  function show(kind, source) {
    if (!A.ready() || A.inBattle() || eating()) return;
    if (!dialog) {
      opener = source || document.activeElement;
      dialog = document.createElement('div'); dialog.id = 'hotpot-dlg'; dialog.className = 'soc-dlg';
      dialog.innerHTML = '<section class="soc-box hp-dialog" role="dialog" aria-modal="true" aria-labelledby="hp-title">' +
        '<header class="hp-head"></header><div class="hp-message" role="status"></div><div class="hp-order-notice" role="status"></div>' +
        '<div class="hp-workspace"><div class="hp-main"><div class="hp-body"></div><footer class="hp-footer"></footer></div>' +
        '<aside class="hp-side" hidden><ul class="hp-seats" aria-label="同桌玩家"></ul></aside></div>' +
        '<div class="hp-chat-dock" hidden><section id="hp-chat" class="hp-chat" aria-label="同桌聊天记录" hidden>' +
        '<div class="hp-chat-log" role="log" aria-label="聊天消息"></div></section>' +
        '<form class="hp-chat-form"><input type="text" maxlength="160" placeholder="和同桌说点什么…" aria-label="聊天消息" required>' +
        '<button type="submit" class="btn primary" aria-label="发送消息" title="回车发送">↵ 发送</button>' +
        '<button type="button" class="btn" data-hp="chatToggle" aria-expanded="false" aria-controls="hp-chat">聊天记录</button></form></div>' +
        '<aside class="hp-waiter-notice" hidden><span aria-hidden="true">🍽️</span><strong role="status"></strong></aside>' +
        '<div class="hp-meal-overlay" role="group" tabindex="-1" aria-labelledby="hp-meal-title" hidden><div class="hp-meal-panel">' +
        '<div class="hp-meal-icon" aria-hidden="true"></div><h3 id="hp-meal-title" role="status"></h3>' +
        '<b class="hp-meal-time" data-hp-meal-time aria-hidden="true"></b><progress aria-label="用餐进度"></progress></div></div></section>';
      document.body.appendChild(dialog);
      dialog.addEventListener('click', clicked);
      dialog.addEventListener('change', changedSelection);
      dialog.addEventListener('input', exchangeInput);
      dialog.addEventListener('submit', sendChat);
      dialog.addEventListener('pointerdown', startDrag);
      document.addEventListener('keydown', keys, true);
    }
    panel = kind; selectedMenu = false; category = 0; zone = 0;
    draw();
    if (!eating()) dialog.querySelector('[data-hp="close"]').focus({ preventScroll:true });
    if (kind === 'game') {
      refresh(true);
      if (room && room.phase === 'lobby' && room.multiplayer && host()) onlineList();
    }
  }
  function close() {
    if (!dialog || eating()) return;
    if (window.HSAUDIO && HSAUDIO.hotpot) HSAUDIO.hotpot(0);
    clearTimeout(waiterNoticeTimer);
    cleanDrag(); dialog.remove(); dialog = null; panel = '';
    chatOpen = false; chatRoom = '';
    document.removeEventListener('keydown', keys, true);
    if (opener && opener.isConnected) opener.focus({ preventScroll:true });
  }
  function keys(e) {
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (chatOpen && canChat() && !eating()) {
        chatOpen = false; drawChat();
        dialog.querySelector('[data-hp="chatToggle"]').focus();
        return;
      }
      close();
    }
    if (e.key !== 'Tab' || !dialog) return;
    if (eating()) { e.preventDefault(); return; }
    var list = Array.from(dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled)')).filter(function (x) { return x.getClientRects().length; });
    if (!list.length) return;
    var index = list.indexOf(document.activeElement);
    if (index < 0 || !e.shiftKey && index === list.length-1 || e.shiftKey && index === 0) {
      e.preventDefault(); list[e.shiftKey ? list.length-1 : 0].focus();
    }
  }
  function wallet() { return '<span class="hp-wallet">持有 <b>£' + money() + '</b></span>'; }
  function exchange() {
    var max = Math.min(999, Math.floor((A.acc().energy || 0) / H.RATE));
    return '<div class="hp-exchange"><strong>20 能量 = £1</strong><p>可用能量 <b>' + (A.acc().energy || 0).toLocaleString('zh-CN') + '</b>　' + wallet() + '</p>' +
      '<label>兑换英镑 <input type="number" inputmode="numeric" id="hp-qty" min="1" max="' + Math.max(1,max) + '" step="1" value="' + Math.min(max || 1, H.FEE) + '"></label>' +
      '<span id="hp-energy">需 ' + Math.min(max || 1,H.FEE) * H.RATE + ' 能量</span>' +
      button('exchange', '兑换', { primary:true, disabled:!max }) +
      '<div class="hp-actions">' + button('restaurant', '前往香巴辣火锅') + '</div></div>';
  }
  function welcome() {
    return '<div class="hp-welcome"><div class="hp-cover"><h3>香巴辣火锅</h3></div><div class="hp-welcome-info">' +
      '<p>每位 £24，饮料另加 £3。上锅后限时三分钟，吃完才计分。剩菜每份扣 ' + H.WASTE_POINTS + ' 分。</p>' +
      '<div class="hp-actions">' + button('single', '单人开桌', { primary:true, disabled:!C.user() }) + button('multi', '联机', { disabled:!C.user() }) +
      button('rank', '玩家排行榜', { disabled:!C.user() }) + button('rewards', '摆件兑换') + button('princes', '去王子街兑换') + '</div>' +
      (!C.user() ? '<p>请在游戏服务器登录后开桌。</p>' : '') +
      invitations.map(function (i) { return '<div class="hp-invite-row"><span>' + esc(i.name) + ' 邀请你来吃火锅</span>' + button('accept', '加入', { value:i.id }) + '</div>'; }).join('') +
      '</div></div>';
  }
  function rewardShop() {
    return '<p class="hp-rewards-balance">' + HSUI.itemIcon('hotpotApproval') + '香巴辣老板的认可 <b>×' + approval() + '</b></p>' +
      '<div class="hp-rewards-grid">' + Object.keys(H.SHOP).map(function (k) {
        var offer = A.shopOffer('hotpotRewards', k);
        return '<button type="button" class="shop-product" data-shop-product="hotpotRewards" data-shop-key="' + k + '" aria-haspopup="dialog">' +
          '<span class="shop-product-icon">' + offer.icon + '</span><b>' + esc(offer.name) + '</b><small>' + H.SHOP[k] + ' 个认可</small></button>';
      }).join('') + '</div>';
  }
  function rankHTML() {
    if (!board) return '<p>' + (loadingBoard ? '正在读取排行榜…' : '暂时无法读取排行榜。') + '</p>';
    return '<p>按单局最高分排列，同分时比较累计得分。联机成绩按全桌得分记录。</p>' +
      (board.me ? '<p>我的排名 <b>第 ' + board.me.rank + ' 名</b> · 最高 ' + board.me.best.toLocaleString('zh-CN') + ' 分</p>' : '') +
      (board.rows.length ? '<table class="hp-rank"><thead><tr><th>名次</th><th>玩家</th><th>单局最高</th><th>累计</th><th>局数</th></tr></thead><tbody>' +
        board.rows.map(function (r) {
          return '<tr' + (r.user === C.user() ? ' class="hp-rank-me"' : '') + '><td>' + r.rank + '</td><th scope="row">' + esc(r.name) +
            '</th><td>' + r.best.toLocaleString('zh-CN') + '</td><td>' + r.total.toLocaleString('zh-CN') + '</td><td>' + r.rounds + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p>还没有玩家上榜。</p>');
  }
  function loadRank(page) {
    if (loadingBoard) return;
    panel = 'rank'; boardPage = page; board = null; loadingBoard = true; draw();
    C.api('GET', '/api/hotpot/rank?page=' + page).then(function (r) {
      loadingBoard = false;
      if (r.ok) { board = r; boardPage = r.page; }
      if (panel === 'rank') draw();
    }, function () { loadingBoard = false; if (panel === 'rank') draw(); });
  }
  function drinks(p) {
    var ids = [''].concat(H.DRINKS.map(function (b) { return b[0]; }));
    return '<fieldset class="hp-drinks"' + (p.paid ? ' disabled' : '') + '><legend>饮料（另加 £3）</legend>' +
      ids.map(function (k) {
        return '<label><input type="radio" name="hp-drink" data-hp-drink value="' + k + '"' +
          (p.drinkChosen && k === p.drink ? ' checked' : '') + '> ' + (k ? H.BEVERAGE[k][1] : '不喝饮料') + '</label>';
      }).join('') + '<label><input data-hp-ice type="checkbox"' + (p.ice ? ' checked' : '') +
      (!p.drink ? ' disabled' : '') + '> 加冰</label></fieldset>';
  }
  function lobby() {
    var p = me();
    if (!p) return '<p>你已经离开了这桌。</p>';
    var list = room.players, allPaid = list.every(function (d) { return d.paid; });
    return '<div class="hp-lobby"><section><h3>' + (room.multiplayer ? '联机桌 · ' + list.length + ' / ' + H.MAX_DINERS : '单人开桌') + '</h3>' +
      '<ul class="hp-diners">' + list.map(function (d) {
        var payer = d.sponsor && list.find(function (s) { return s.user === d.sponsor; });
        return '<li><b>' + esc(d.name) + (d.user === room.host ? ' · 房主' : '') + '</b><span>' +
          (d.drink ? H.BEVERAGE[d.drink][1] + (d.ice ? '加冰 · ' : ' · ') : '') +
          (payer ? esc(payer.name) + (d.user === p.user ? '请了你。' : ' 请客') : d.paid ? '已准备' : d.drinkChosen ? '未准备' : '还没选饮料') + '</span>' +
          (room.multiplayer && d.user !== p.user && !d.paid ?
            button('treat', d.drinkChosen ? '请客 £' + H.fee(d) : '请客', { value:d.user, disabled:!d.drinkChosen,
              desc:d.drinkChosen ? '请' + d.name + '吃火锅，£' + H.fee(d) : d.name + '选好饮料后可以请客' }) : '') + '</li>';
      }).join('') + '</ul>' + drinks(p) +
      '<div class="hp-actions">' + (!p.paid ? button('pay', (room.multiplayer ? '准备并付款' : '付款并点菜') + ' £' + H.fee(p), { primary:true, disabled:!p.drinkChosen }) : '') +
      (host() && allPaid && (!room.multiplayer || list.length >= 2) ? button('start', '开始点菜', { primary:true }) : '') +
      button('leave', '离开桌子') + button('princes', '去王子街兑换') + '</div></section>' +
      (room.multiplayer && host() ? '<section><h3>邀请在线玩家</h3><div class="hp-invite-list">' +
        (online.length ? online.map(function (u) {
          var sent = room.invites.indexOf(u.user) >= 0, seated = list.some(function (d) { return d.user === u.user; });
          return '<div class="hp-invite-row"><span>' + esc(u.name || u.user) + '</span>' +
            button('invite', seated ? '已入席' : sent ? '已邀请' : '邀请', { value:u.user, disabled:sent || seated || room.players.length >= H.MAX_DINERS }) + '</div>';
        }).join('') : '<p>当前没有可邀请的在线玩家。</p>') + '</div>' + button('find', '刷新在线列表') + '</section>' : '') + '</div>';
  }
  function typeMenu() {
    return '<h3>选锅型</h3><div class="hp-choices">' + H.TYPES.map(function (p) {
      var locked = p[0] === 'triple' && (!room.multiplayer || room.players.length <= 4);
      return button('type', '<span class="hp-pot-sample" aria-hidden="true">' + ['mala','clear','tomato'].slice(0, p[2]).map(function (k) {
        return '<span' + brothStyle(k) + '></span>';
      }).join('') + '</span><strong>' + p[1] + '</strong><small>' +
        p[2] + ' 个锅底' + (locked ? ' · 需至少五人联机' : '') + '</small>', { value:p[0], disabled:locked });
    }).join('') + '</div>';
  }
  function brothStyle(k) {
    return ' style="--soup:' + H.BROTH[k][3] + ';--soup-photo:url(../images/hotpot/broth-' + k + '.webp)"';
  }
  function brothMenu() {
    var cap = H.TYPE[room.pot][2], chosen = room.broths;
    return '<h3>选锅底 <small>' + chosen.length + ' / ' + cap + '</small></h3><div class="hp-choices hp-broth-choices">' +
      H.BROTHS.map(function (b) {
        var on = chosen.indexOf(b[0]) >= 0;
        return button('broth', '<span class="hp-swatch" aria-hidden="true"' + brothStyle(b[0]) + '></span><span class="hp-broth-label"><strong>' + b[1] +
          '</strong><small>预热约 ' + b[2] + ' 秒</small></span>', { value:b[0], pressed:on, disabled:!on && chosen.length >= cap });
      }).join('') + '</div>';
  }
  function foodName(k) { return H.FOOD[k][1]; }
  function icon(k, age) {
    var f = H.FOOD[k];
    var src = k === 'squid' ? formImg(SPMAP.squid, 0) : 'images/hotpot/food-' + k + '.webp';
    return '<img class="hp-food-img' + (f[3] && age >= f[2] * 1000 ? ' hp-cooked-art' : '') + '" data-hp-art="' + k +
      '" src="' + esc(src) + '" alt="" draggable="false">';
  }
  function tasteHint(k) {
    var f = H.FOOD[k];
    return f[2] ? '约 ' + f[2] + ' 秒' : '可直接吃';
  }
  function orderMenu(draft) {
    var group = H.MENU[category];
    return '<nav class="hp-tabs" aria-label="食材分类">' + H.MENU.map(function (g, i) {
      var n = g[1].reduce(function (sum, f) { return sum + (draft[f[0]] || 0); }, 0);
      return button('category', g[0] + (n ? ' ' + n : ''), { value:i, pressed:i === category });
    }).join('') + '</nav><div class="hp-menu-grid">' + group[1].map(function (f) {
      var k = f[0], n = draft[k] || 0, missing = k === 'clam' && room.noClams;
      return '<div class="hp-ingredient">' + button('plus', icon(k) + '<span><strong>' + f[1] + '</strong><small>' +
        (missing ? '今日没货' : tasteHint(k)) + '</small></span><span class="hp-add-symbol" aria-hidden="true">＋</span>',
        { value:k, disabled:missing || n >= 3, desc:'增加一份' + f[1] }) + '<div class="hp-stepper">' +
        button('minus', '−', { value:k, disabled:!n, desc:'减少一份' + f[1] }) + '<span><b>' + n + '</b> 份</span></div></div>';
    }).join('') + '</div>';
  }
  function stockCard(k) {
    var cold = H.FOOD[k][2] === 0;
    return '<button type="button" class="hp-food" data-hp="' + (cold ? 'cold' : 'drop') + '" data-value="' + k +
      '" data-hp-drag="' + (cold ? 'cold' : 'raw') + '"' + (cold ? '' : ' aria-describedby="hp-cooking-help"') + '>' + icon(k) + '<span>' + foodName(k) + ' <b>×' + room.stock[k] +
      '</b></span><small>' + tasteHint(k) + '</small></button>';
  }
  function cookingFood(f) {
    return '<button type="button" class="hp-food hp-in-soup" data-hp="scoop" data-hp-drag="cooked" data-value="' + f.id +
      '" data-food="' + f.food + '" data-since="' + f.since + '">' + icon(f.food, now() - f.since) +
      '<span class="hp-cook-state"><span aria-hidden="true"></span><span></span></span>' +
      '<span>' + foodName(f.food) + '</span><small data-hp-age></small></button>';
  }
  function platedFood(f) {
    var eater = H.eatingDish(room, f.id), label = H.FOOD[f.food][2] ? f.label : '冷菜';
    var quality = f.label === '煮过头了' ? 'over' : f.points === 100 ? 'best' : 'under';
    return '<button type="button" class="hp-food hp-on-plate" data-hp="eat" data-value="' + f.id + '"' + (eater ? ' disabled' : '') + '>' +
      icon(f.food, f.age) + '<span>' + foodName(f.food) + '</span><small class="hp-dish-' + quality + '">' + label + '</small>' +
      (f.brothBonus ? '<small class="hp-broth-bonus">换锅 +' + f.brothBonus + '</small>' : '') + '<small>' +
      (eater ? '正在吃' : '吃 · ' + (H.eatTime(f.food) / 1000).toFixed(1) + 's') + '</small></button>';
  }
  function cookingTable() {
    var stocks = Object.keys(room.stock);
    var plate = H.onPlate(room, C.user()), p = me();
    var drink = p && p.drankAt == null && H.BEVERAGE[p.drink];
    return '<div class="hp-cooking"><section class="hp-stock" data-hp-scroll="stock"><h3>备菜</h3>' +
      (stocks.length ? '<div class="hp-stock-grid">' + stocks.map(stockCard).join('') + '</div>' : '<p>备菜用完了。可以叫服务员加菜。</p>') + '</section>' +
      '<div class="hp-table"><div class="hp-pot hp-pot-' + room.broths.length + '" aria-label="' + H.TYPE[room.pot][1] + '">' +
      room.broths.map(function (k, i) {
        var b = H.BROTH[k], r = room.ready[i];
        return '<section class="hp-soup' + (zone === i ? ' hp-selected' : '') + (now() >= r ? ' hp-is-ready' : '') + '" data-hp-zone="' + i + '"' + brothStyle(k) + '>' + boilBubbles +
          button('zone', '<b>' + b[1] + '</b><small data-hp-ready="' + r + '"></small>', { value:i, pressed:zone === i }) +
          '<div class="hp-soup-food" data-hp-scroll="pot-' + i + '">' + room.boiling.filter(function (f) { return f.zone === i; }).map(cookingFood).join('') + '</div></section>';
      }).join('') + '</div><p class="hp-help" id="hp-cooking-help">拖食材进烧开的锅底，熟了捞进盘里。点盘里的菜或饮料用餐。' +
      (room.broths.length > 1 ? '<br>连续往不同口味下菜，吃完这份 +' + H.BROTH_SWITCH_POINTS + ' 分。' : '') + '</p></div>' +
      '<section class="hp-plate" data-hp-plate data-hp-scroll="plate"><h3>' + (room.multiplayer ? '共享盘子' : '我的盘子') + ' <small>' + plate.length + ' 份</small></h3>' +
      '<div class="hp-plate-food">' + (drink ? '<button type="button" class="hp-food hp-on-plate" data-hp="sip"><span class="hp-glyph" aria-hidden="true">' + drink[2] +
        '</span><span>' + drink[1] + (p.ice ? ' · 加冰' : '') + '</span><small>喝 · ' + (H.drinkTime(p) / 1000).toFixed(1) + 's</small></button>' : '') +
      plate.reverse().map(platedFood).join('') + '</div>' + (!plate.length && !drink ? '<p>把煮好的食材捞到这里。</p>' : '') + '</section></div>';
  }
  function summary() {
    var r = room.result;
    if (!r) return '<div class="hp-result"><h3>火锅桌已关闭</h3><p>' + (room.mine ? '正在退还入席费用…' : '已付费用会原路退回。') + '</p></div>';
    return '<div class="hp-result"><h3>本桌美味总分</h3><strong class="hp-score">' + r.points.toLocaleString('zh-CN') + '</strong>' +
      '<p>' + (r.players ? '吃完 ' + r.count + ' 份菜 · 喝完 ' + r.drinks + ' 杯' : '共出锅 ' + r.count + ' 份') +
      ' · ' + r.golden + ' 份恰到好处 · 菜品平均 ' + r.mean + ' 分</p>' +
      (r.brothBonus ? '<p>换锅底加分 +' + r.brothBonus + '</p>' : '') +
      (r.wasted ? '<p class="hp-waste">剩余食材 ' + r.wasted + ' 份 · 扣 ' + r.penalty + ' 分</p>' : '') +
      '<div class="hp-award">' + HSUI.itemIcon('hotpotApproval') + '每位获得 香巴辣老板的认可 ×' + r.reward +
      (room.mine ? ' · 待到账' : '') + '</div></div>';
  }
  function canChat() {
    return CONTENT.playerChatEnabled && panel === 'game' && room && room.multiplayer && !room.left && room.phase !== 'cancelled';
  }
  function drawSide() {
    var side = dialog.querySelector('.hp-side'), visible = panel === 'game' && room && !room.left && room.phase !== 'cancelled';
    side.hidden = !visible;
    if (visible) {
      side.classList.toggle('hp-solo', !room.multiplayer);
      var seats = side.querySelector('.hp-seats');
      var players = room.players.map(function (p) { return [p.user, p.name, p.gender, p.outfit]; });
      var key = JSON.stringify(players);
      if (seats.dataset.players !== key) {
        seats.innerHTML = players.map(function (p) {
          var id = '@' + esc(p[0]), name = esc(p[1]);
          return '<li data-hp-player="' + esc(p[0]) + '"><div class="hp-seat-art" role="img" aria-label="' + name + '的全身装扮">' +
            HSWARDROBE.figureHTML({ gender:p[2] }, p[3]) + '</div><div class="hp-seat-id"><b title="' + name + '">' + name +
            '</b><small title="' + id + '">' + id + '</small></div><div class="hp-speech" hidden><span></span></div></li>';
        }).join('');
        seats.dataset.players = key;
      }
    }
    drawChat();
  }
  function drawChat() {
    var dock = dialog.querySelector('.hp-chat-dock'), pane = dock.querySelector('.hp-chat'), visible = canChat();
    dock.hidden = !visible;
    if (!visible) return;
    var toggle = dock.querySelector('[data-hp="chatToggle"]'), input = dock.querySelector('input'), log = pane.querySelector('.hp-chat-log');
    if (chatRoom !== room.id) { chatRoom = room.id; chatOpen = false; input.value = ''; }
    var reopening = pane.hidden;
    pane.hidden = !chatOpen;
    toggle.setAttribute('aria-expanded', chatOpen);
    toggle.textContent = chatOpen ? '收起记录' : '聊天记录';
    toggle.disabled = eating();
    input.disabled = dock.querySelector('[type="submit"]').disabled = eating() || room.phase === 'done';
    if (!chatOpen) return;
    var history = room.chat || [], sameRoom = log.dataset.room === room.id;
    var latest = history.length ? String(history[history.length - 1].id) : '';
    var atEnd = reopening || !sameRoom || log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    if (!sameRoom || log.dataset.latest !== latest) {
      log.innerHTML = history.map(function (m) {
        return '<div class="hp-chat-message' + (m.user === C.user() ? ' hp-chat-own' : '') + '"><b>' + esc(m.name) + '</b><p>' + esc(m.text) + '</p></div>';
      }).join('') || '<p>还没有聊天消息。</p>';
      log.dataset.room = room.id;
      log.dataset.latest = latest;
    }
    if (atEnd) log.scrollTop = log.scrollHeight;
  }
  function drawSpeech(t) {
    if (!canChat()) return;
    var recent = new Map(), history = room.chat || [];
    for (var i = history.length - 1; i >= 0 && t - history[i].at < 7500; i--) {
      if (!recent.has(history[i].user)) recent.set(history[i].user, history[i]);
    }
    dialog.querySelectorAll('[data-hp-player]').forEach(function (seat) {
      var msg = recent.get(seat.dataset.hpPlayer), bubble = seat.querySelector('.hp-speech');
      bubble.hidden = !msg;
      if (!msg || bubble.dataset.message === String(msg.id)) return;
      bubble.dataset.message = msg.id;
      bubble.firstElementChild.textContent = msg.text;
      bubble.title = msg.text;
    });
  }
  function sendChat(e) {
    if (!e.target.matches('.hp-chat-form')) return;
    e.preventDefault();
    if (!canChat() || room.phase === 'done' || eating()) return;
    var input = e.target.querySelector('input'), text = input.value.trim();
    if (!text) return;
    run('chat', { text:text }, function () { if (input.value.trim() === text) input.value = ''; });
  }
  function showWaiterNotice(text) {
    if (!dialog || panel !== 'game') return;
    var notice = dialog.querySelector('.hp-waiter-notice'), title = notice.querySelector('strong');
    notice.hidden = false; title.textContent = text;
    clearTimeout(waiterNoticeTimer);
    waiterNoticeTimer = setTimeout(function () { notice.hidden = true; title.textContent = ''; }, 3000);
  }
  function drawOrderNotice(t) {
    var notice = dialog.querySelector('.hp-order-notice'), order = cooking() && room.lastOrder;
    var key = order && t - order.at < 6500 ? room.id + ':' + order.at : '';
    if (notice.dataset.order === key) return;
    notice.dataset.order = key;
    if (!key) { notice.textContent = ''; return; }
    var dishes = Object.keys(order.dishes).map(function (k) { return order.dishes[k] + '份' + foodName(k); }).join('、');
    notice.textContent = order.name ? order.name + '下单了' + dishes :
      dishes ? '点菜时间到，已下单' + dishes : '点菜时间到，还没有选菜。可以叫服务员加菜。';
  }
  function draw() {
    if (!dialog) return;
    var body = dialog.querySelector('.hp-body'), focused = document.activeElement, focusKey;
    if (dialog.contains(focused) && focused.dataset.hp) focusKey = [focused.dataset.hp, focused.dataset.value];
    var positions = {};
    dialog.querySelectorAll('[data-hp-scroll]').forEach(function (el) { positions[el.dataset.hpScroll] = el.scrollTop; });
    var phase = room && room.phase, flow = panel === 'game' && (phase === 'type' || phase === 'broth' || phase === 'order');
    var step = flow ? ['type','broth','order'].indexOf(phase) + 1 : 0;
    var head = dialog.querySelector('.hp-head'), foot = dialog.querySelector('.hp-footer'), controls = '', html;
    var title = panel === 'exchange' ? '兑换英镑' : panel === 'rank' ? '火锅玩家排行榜' : panel === 'rewards' ? '摆件兑换' :
      phase === 'done' ? '用餐结算' : '煮火锅';
    head.innerHTML = '<div><h2 id="hp-title">' + title + '</h2>' + (flow ? '<small>点菜 · ' + step + ' / 3</small>' : '') + '</div>' +
      '<div class="hp-head-actions">' + (cooking() ? '<small>' + (room.multiplayer ? '全桌分数' : '我的分数') + ' <b>' +
        H.score(room, room.multiplayer ? null : me()).points + '</b></small><span class="hp-clock" data-hp-clock></span>' + button('waiter', '叫服务员') : wallet()) +
      (flow && phase === 'order' ? '<span class="hp-clock" role="timer" data-hp-order-clock></span>' : '') +
      button('close', cooking() ? '暂离' : '关闭') + '</div>';
    var results = panel === 'game' && phase === 'done', box = dialog.querySelector('.hp-dialog');
    box.classList.toggle('hp-wide', cooking() || flow || !!canChat() || results);
    box.classList.toggle('hp-results-view', results);
    if (panel === 'exchange') html = exchange();
    else if (panel === 'rewards') {
      html = rewardShop(); controls = button('gameBack', '返回火锅');
    }
    else if (panel === 'rank') {
      html = rankHTML();
      controls = button('gameBack', '返回火锅') + (board && board.pages > 1 ?
        button('rankPage', '上一页', { value:board.page - 1, disabled:board.page === 0 }) +
        button('rankPage', '下一页', { value:board.page + 1, disabled:board.page + 1 >= board.pages }) :
        !board && !loadingBoard ? button('rankPage', '重试', { value:boardPage }) : '');
    }
    else if (!room) html = welcome();
    else if (room.left || phase === 'done' || phase === 'cancelled') {
      html = summary();
      controls = room.mine ? button('settle', '结算并领取') : button('rank', '玩家排行榜') + button('rewards', '摆件兑换') + button('new', '返回开桌', { primary:true });
    } else if (phase === 'lobby') html = lobby();
    else if (phase === 'type') html = typeMenu();
    else if (phase === 'broth') {
      html = brothMenu();
      controls = button('back', '上一步') + button('brothDone', '去点菜', { primary:true, disabled:room.broths.length !== H.TYPE[room.pot][2] });
    } else if (phase === 'order') {
      html = orderMenu(room.draft);
      controls = button('serveOrder', '下单上锅', { primary:true, disabled:!Object.keys(room.draft).length });
    } else if (selectedMenu && room.waiter && !room.waiter.deliver && now() >= room.waiter.arrives) {
      html = '<h3>想加点什么？</h3>' + orderMenu(room.waiter.draft);
      controls = button('closeOrder', '返回锅桌') + button('addOrder', '提交加菜', { primary:true, disabled:!Object.keys(room.waiter.draft).length });
    } else html = cookingTable();
    if (flow && host()) controls = button('cancel', '取消本桌') + controls;
    body.innerHTML = html; body.dataset.hpScroll = 'body';
    foot.innerHTML = controls; foot.hidden = !controls;
    drawSide();
    dialog.querySelectorAll('[data-hp-scroll]').forEach(function (el) { el.scrollTop = positions[el.dataset.hpScroll] || 0; });
    var leavingMeal = drawMealOverlay(head, body, foot);
    if (leavingMeal) {
      var target = dialog.querySelector('.hp-on-plate:not(:disabled), .hp-soup.hp-selected > .btn') ||
        dialog.querySelector('[data-hp="close"]');
      target.focus({ preventScroll:true });
    } else if (focusKey && !eating()) {
      var again = Array.from(dialog.querySelectorAll('[data-hp]:not(:disabled)')).find(function (el) { return el.dataset.hp === focusKey[0] && el.dataset.value === focusKey[1]; });
      if (again) again.focus({ preventScroll:true });
    }
    tick();
  }
  function drawMealOverlay(head, body, foot) {
    var overlay = dialog.querySelector('.hp-meal-overlay'), wasOpen = !overlay.hidden, locked = eating();
    overlay.hidden = !locked;
    head.inert = body.inert = foot.inert = dialog.querySelector('.hp-side').inert = dialog.querySelector('.hp-chat-dock').inert = locked;
    if (!locked) return wasOpen;
    cleanDrag();
    dialog.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    var job = meal(), title = overlay.querySelector('h3'), visual = overlay.querySelector('.hp-meal-icon');
    var drink = job && job.kind === 'drink' && H.BEVERAGE[me().drink];
    var text = drink ? '正在喝' + drink[1] : job ? '正在吃' + foodName(job.food) : '准备中…';
    if (title.textContent !== text) {
      var dish = job && !drink && room.served.find(function (f) { return f.id === job.id; });
      visual.innerHTML = drink ? '<span class="hp-glyph">' + drink[2] + '</span>' : job ?
        icon(job.food, dish && dish.age) : '<span class="hp-glyph">🍽️</span>';
      title.textContent = text;
    }
    if (!job) {
      overlay.querySelector('progress').removeAttribute('value');
      overlay.querySelector('[data-hp-meal-time]').textContent = ' ';
    }
    if (!wasOpen) overlay.focus({ preventScroll:true });
    return false;
  }
  function tick() {
    if (window.HSAUDIO && HSAUDIO.hotpot) HSAUDIO.hotpot(cooking() ? room.deadline - clockOffset : 0);
    var t = now(), orderClock = dialog.querySelector('[data-hp-order-clock]');
    drawOrderNotice(t);
    drawSpeech(t);
    if (orderClock && room.orderDeadline) {
      orderClock.textContent = '点菜 ' + clock(room.orderDeadline - t);
      if (t >= room.orderDeadline) dialog.querySelectorAll('.hp-stepper .btn, [data-hp="serveOrder"]').forEach(function (b) { b.disabled = true; });
    }
    if (!cooking()) return;
    var clockEl = dialog.querySelector('[data-hp-clock]'), waiter = dialog.querySelector('[data-hp="waiter"]'), w = room.waiter;
    var job = meal(), mealTime = dialog.querySelector('[data-hp-meal-time]'), wait = room.waiterAgain > t;
    if (clockEl) clockEl.textContent = clock(room.deadline - t);
    if (job && mealTime) {
      var remaining = Math.max(0, job.until - t);
      var duration = job.kind === 'drink' ? H.drinkTime(me()) : H.eatTime(job.food);
      mealTime.textContent = (remaining / 1000).toFixed(1) + ' 秒';
      dialog.querySelector('.hp-meal-panel progress').value = Math.max(0, 1 - remaining / duration);
      if (t >= job.until || t >= room.deadline) refresh(true);
    }
    if (waiter) {
      waiter.textContent = !w ? wait ? '再叫 ' + second(room.waiterAgain - t) + 's' : '叫服务员' :
        w.deliver ? '加菜 ' + second(w.deliver - t) + 's' : t < w.arrives ? '服务员 ' + second(w.arrives - t) + 's' : '加菜';
      waiter.disabled = eating() || wait || !!(w && (w.deliver || t < w.arrives)) || t >= room.deadline;
      if (w && !w.deliver && t >= w.arrives && t - w.arrives < 5000 && dialog.dataset.waiterArrival !== String(w.arrives)) {
        dialog.dataset.waiterArrival = String(w.arrives);
        showWaiterNotice('想加点什么？');
      }
    }
    dialog.querySelectorAll('[data-hp-ready]').forEach(function (el) {
      var left = +el.dataset.hpReady - t;
      el.textContent = left > 0 ? '预热 ' + second(left) + 's' : '已烧开';
      el.closest('.hp-soup').classList.toggle('hp-is-ready', left <= 0);
    });
    dialog.querySelectorAll('[data-since]').forEach(function (el) {
      var age = Math.max(0, t - +el.dataset.since), f = H.FOOD[el.dataset.food], q = H.outcome(f, age);
      var ready = q.points === 100, over = q.label === '煮过头了', state = el.querySelector('.hp-cook-state');
      el.querySelector('[data-hp-age]').textContent = (age / 1000).toFixed(1) + 's';
      if (state.lastElementChild.textContent !== q.label) {
        state.firstElementChild.textContent = ready ? '😋' : over ? '🥵' : '⏳';
        state.lastElementChild.textContent = q.label;
        el.classList.toggle('hp-golden', ready);
        el.classList.toggle('hp-over', over);
      }
      if (f[3]) el.querySelector('.hp-food-img').classList.toggle('hp-cooked-art', age >= f[2] * 1000);
    });
  }
  function receive(r) {
    if (!r || !r.ok) return;
    if (r.now < snapshotAt || room && r.room && room.id === r.room.id && r.room.version < room.version) return;
    snapshotAt = r.now; clockOffset = r.now - Date.now();
    var before = room, next = r.room;
    invitations = r.invitations || [];
    if (!next && before && (before.phase === 'done' || before.phase === 'cancelled' || before.left) && !before.mine) next = before;
    room = next;
    var diner = me();
    var oldDiner = before && room && before.id === room.id && before.players.find(function (p) { return p.user === C.user(); });
    if (!before || !room || before.phase !== room.phase) {
      category = 0;
      if (room && room.phase === 'done') chatOpen = false;
    }
    if (!room || !room.waiter || room.waiter.deliver) selectedMenu = false;
    if (!before || !room || before.id !== room.id || before.version !== room.version || before.mine !== room.mine ||
      before.players.some(function (p, i) { return room.players[i] && (p.paid !== room.players[i].paid || p.sponsor !== room.players[i].sponsor); }) ||
      before.invites.length !== room.invites.length) draw();
    else if (dialog && panel === 'game') drawSide();
    if (diner && diner.sponsor && oldDiner && diner.sponsor !== oldDiner.sponsor) {
      var payer = room.players.find(function (p) { return p.user === diner.sponsor; });
      if (payer) alert(payer.name + '请了你。');
    }
    if (room && before && before.id === room.id && room.phase === 'cooking' && room.lastDelivery !== before.lastDelivery &&
        r.now - room.lastDelivery < 5000) showWaiterNotice('菜来也！！');
    if (dialog && panel === 'game' && room && room.phase === 'lobby' && room.multiplayer && host() &&
        (!before || before.id !== room.id || before.host !== room.host)) onlineList();
    if (dialog && panel === 'game' && room && room.mine && (room.phase === 'done' || room.phase === 'cancelled' || room.left) && !busy) settle();
  }
  function refresh(force) {
    if (!dialog || panel !== 'game' || !C.user() || busy || reading || !force && Date.now() - lastRead < 1500) return;
    if (!force && room && !room.mine && (room.phase === 'done' || room.phase === 'cancelled' || room.left)) return;
    reading = true; lastRead = Date.now();
    C.api('GET', '/api/hotpot').then(function (r) {
      reading = false;
      if (!r.ok) { alert(r.error || '暂时连不上这桌火锅'); return; }
      receive(r);
    }, function () { reading = false; alert('连接中断，正在重连…'); });
  }
  function run(action, fields, done) {
    if (!C.user() || busy || eating()) return;
    busy = true;
    var startsMeal = action === 'eat' || action === 'sip';
    if (startsMeal) { mealPending = true; draw(); }
    var args = Object.assign({ action:action, room:room && room.id, phase:room && room.phase, command:Date.now().toString(36) + '-' + (++seq).toString(36) + '-' + Math.random().toString(36).slice(2, 8) }, fields || {});
    C.api('POST', '/api/hotpot', args).then(function (r) {
      busy = false;
      if (startsMeal) { mealPending = false; if (!r.ok) draw(); }
      if (!r.ok) { alert(r.error || '没能完成操作'); refresh(true); return; }
      alert(''); receive(r);
      if (done) done(r);
    }, function () {
      busy = false;
      if (startsMeal) { mealPending = false; draw(); }
      alert('连接中断，正在核对桌况…'); refresh(true);
    });
  }
  function tx(args, done) {
    if (busy) return;
    busy = true;
    A.hotpotTx(args, function (r) {
      busy = false; alert(''); done(r);
    }, function (msg) { busy = false; alert(msg || '没能完成结算，请重试。'); });
  }
  function settle() {
    if (!room || !room.mine) return;
    var id = room.id;
    tx({ a:'settle', id:id }, function (r) {
      if (room && room.id === id) room.mine = false;
      draw();
      var award = dialog && dialog.querySelector('.hp-award');
      if (r.reward && award) { A.rewardShown(); HSREWARD.reveal(dialog, '.hp-award'); }
      if (r.refund) alert('已退回 £' + r.refund + '。');
    });
  }
  function onlineList() {
    if (!C.user()) return;
    C.api('GET','/api/players').then(function (r) {
      online = (r.players || []).filter(function (p) { return p.online && !p.me && !p.busy; }); draw();
    }, function () { alert('没能获取在线玩家，请重试。'); });
  }
  function join(id, trigger) {
    if (eating()) return;
    if (!A.ready() || A.inBattle()) { A.toast('结束战斗后再接受火锅邀请。'); return; }
    hideNotice(); A.goHotpot(false); show('game', trigger);
    run('accept', { id:id });
  }
  function hideNotice() { if (notice) { notice.remove(); notice = null; } }
  function invited(m) {
    hideNotice();
    notice = document.createElement('aside'); notice.className = 'hp-invite-toast';
    notice.setAttribute('role','status');
    notice.innerHTML = '<span>' + esc(m.name) + ' 邀请你来吃火锅</span>' +
      button('accept', '加入', { value:m.id, primary:true }) + button('decline', '婉拒', { value:m.id });
    document.body.appendChild(notice);
    var own = notice;
    setTimeout(function () { if (notice === own) hideNotice(); }, 60000);
  }
  function changed(id) { if (room && room.id === id) refresh(true); }
  function changedSelection(e) {
    if (!e.target.matches('[data-hp-drink],[data-hp-ice]')) return;
    var d = dialog.querySelector('[data-hp-drink]:checked'), ice = dialog.querySelector('[data-hp-ice]');
    if (busy) { draw(); return; }
    if (d) run('drink', { drink:d.value, ice:ice.checked && !!d.value });
  }
  function exchangeInput(e) {
    if (e.target.id !== 'hp-qty') return;
    var n = e.target.valueAsNumber, valid = Number.isInteger(n) && n >= 1 && n <= Math.min(999, Math.floor((A.acc().energy || 0) / H.RATE));
    dialog.querySelector('[data-hp="exchange"]').disabled = !valid;
    dialog.querySelector('#hp-energy').textContent = valid ? '需 ' + n * H.RATE + ' 能量' : '请输入可兑换的整数';
  }
  function clicked(e) {
    var b = e.target.closest('[data-hp]');
    if (!b || b.disabled || eating()) return;
    var k = b.dataset.hp, v = b.dataset.value;
    if (Date.now() < ignoreClick && b.hasAttribute('data-hp-drag')) return;
    if (k === 'close') { close(); return; }
    if (k === 'chatToggle' && canChat()) { chatOpen = !chatOpen; drawChat(); return; }
    if (k === 'accept') { join(v, b); return; }
    if (k === 'princes' || k === 'restaurant') { close(); A.goHotpot(k === 'princes'); show(k === 'princes' ? 'exchange' : 'game'); return; }
    if (busy) return;
    if (k === 'exchange') { tx({ a:'exchange', n:dialog.querySelector('#hp-qty').valueAsNumber }, function (r) { draw(); alert('已兑换 £' + r.n + '。'); }); return; }
    if (k === 'new') { room = null; draw(); refresh(true); return; }
    if (k === 'rank' || k === 'rankPage') { loadRank(k === 'rank' ? 0 : +v); return; }
    if (k === 'rewards') { panel = 'rewards'; draw(); return; }
    if (k === 'gameBack') { panel = 'game'; draw(); refresh(true); return; }
    if (k === 'single' || k === 'multi') {
      run('create', { multi:k === 'multi' }); return;
    }
    if (k === 'find') { onlineList(); return; }
    if (k === 'invite') { run(k, { user:v }, function () { alert('邀请已发出。'); }); return; }
    if (k === 'pay') {
      var id = room.id;
      tx({ a:'pay', id:id }, function () {
        if (room.multiplayer) run('sync'); else run('start');
      }); return;
    }
    if (k === 'treat') {
      var guest = room.players.find(function (p) { return p.user === v; });
      if (!guest || guest.paid || !guest.drinkChosen) return;
      var bill = H.fee(guest);
      if (!window.confirm('帮 ' + guest.name + ' 支付 £' + bill + ' 的火锅费用' + (guest.drink ? '（含饮料）' : '') + '？')) return;
      tx({ a:'treat', id:room.id, guest:v, quote:bill }, function () {
        run('sync', {}, function () { alert('已替 ' + guest.name + ' 付款。'); });
      });
      return;
    }
    if (k === 'settle') { settle(); return; }
    if (k === 'category') { category = +v; draw(); return; }
    if (k === 'zone') { zone = +v; draw(); return; }
    if (k === 'waiter' && room.waiter) { selectedMenu = true; category = 0; draw(); return; }
    if (k === 'closeOrder') { selectedMenu = false; draw(); return; }
    if (k === 'addOrder') { run(k, {}, function () { selectedMenu = false; draw(); }); return; }
    if (k === 'drop') return;
    if (k === 'scoop') { run(k, { id:+v }); return; }
    if (k === 'eat') { run(k, { id:+v }); return; }
    if (k === 'sip') { run(k); return; }
    if (k === 'cold') { run(k, { food:v }); return; }
    if (k === 'type' || k === 'broth') { run(k, k === 'type' ? { pot:v } : { broth:v }); return; }
    if (k === 'plus' || k === 'minus') { run('portion', { food:v, delta:k === 'plus' ? 1 : -1 }); return; }
    if (k === 'leave') {
      run(k, {}, function () { if (room && !room.mine) { room = null; draw(); } }); return;
    }
    if (k === 'cancel' && !window.confirm('取消本桌并退回已付的英镑？')) return;
    run(k);
  }
  function startDrag(e) {
    var el = e.target.closest('[data-hp-drag]');
    if (!el || e.button !== 0 || busy || !cooking() || eating()) return;
    cleanDrag();
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, kind:el.dataset.hpDrag, value:el.dataset.value, el:el };
    document.addEventListener('pointermove', moveDrag, { passive:false });
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', cleanDrag);
  }
  function moveDrag(e) {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    e.preventDefault();
    if (!drag.ghost) {
      var ghost = drag.el.cloneNode(true); ghost.classList.add('hp-drag-ghost'); ghost.removeAttribute('tabindex');
      ghost.setAttribute('aria-hidden','true'); document.body.appendChild(ghost); drag.ghost = ghost;
      if (e.pointerType === 'touch') dialog.setPointerCapture(e.pointerId);
      dialog.classList.add(drag.kind === 'raw' ? 'hp-dragging-raw' : 'hp-dragging-plate');
    }
    drag.ghost.style.left = e.clientX + 'px'; drag.ghost.style.top = e.clientY + 'px';
  }
  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var d = drag, target = document.elementFromPoint(e.clientX,e.clientY);
    cleanDrag();
    if (!d.ghost) return;
    ignoreClick = Date.now() + 350;
    if (!target || !dialog || !dialog.contains(target)) return;
    var soup = target.closest('[data-hp-zone]'), plate = target.closest('[data-hp-plate]');
    if (d.kind === 'raw' && soup) run('drop', { food:d.value, zone:+soup.dataset.hpZone });
    if (d.kind === 'cooked' && plate) run('scoop', { id:+d.value });
    if (d.kind === 'cold' && plate) run('cold', { food:d.value });
  }
  function cleanDrag() {
    if (drag && drag.ghost) drag.ghost.remove();
    if (drag && dialog && dialog.hasPointerCapture(drag.id)) dialog.releasePointerCapture(drag.id);
    drag = null;
    if (dialog) dialog.classList.remove('hp-dragging-raw','hp-dragging-plate');
    document.removeEventListener('pointermove', moveDrag);
    document.removeEventListener('pointerup', endDrag);
    document.removeEventListener('pointercancel', cleanDrag);
  }
  document.addEventListener('click', function (e) {
    var game = e.target.closest('[data-hotpot-open]'), change = e.target.closest('[data-hotpot-exchange]');
    if (game || change) { show(game ? 'game' : 'exchange', game || change); return; }
    var n = e.target.closest('.hp-invite-toast [data-hp]');
    if (n && n.dataset.hp === 'accept') join(n.dataset.value, n);
    else if (n && n.dataset.hp === 'decline') {
      hideNotice();
      C.api('POST','/api/hotpot',{ action:'decline', id:n.dataset.value }).catch(function () {});
    }
  });
  setInterval(function () { if (dialog) { tick(); refresh(false); } }, 180);
  return { invited:invited, changed:changed, cooking:cooking, rewards:function () { show('rewards'); },
    refreshRewards:function () { if (panel === 'rewards') draw(); } };
})();
