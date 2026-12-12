/* 海伦娜续章与每日堆雪人：对话完成、拼图校验和奖励由服务器交易确认。 */
var HSHELENA = (function () {
  'use strict';
  var opening = false;
  var LINES = [
    { n: '你', scene: 'hl_highland', t: '莫格伦，我已经尽力向你证明了自己。请和我回去吧，鲁普雷希特骑士还守在那片雪地上。' },
    { n: '莫格伦', img: 'glen', t: '高地记得你的每一次进攻。你的决心，我认可了。走吧，让我看看究竟是谁，把这片雪地困在了同一场梦里。' },
    { n: '旁白', scene: 'hl_wonderland', img: 'glen', opponent: 'bttp_christmas', effect: '破石之蹄', t: '莫格伦踏碎骑士召来的冰雪。鹿蹄与骑士的兵刃相撞，清亮的震鸣划过雪原；bttp踉跄着后退，遮住眼睛的阴影忽然裂开了一瞬。' },
    { n: 'bttp', img: 'bttp_christmas', t: '……是你？别相信那些理所当然的事。我们的记忆……被命运的主人改写了。不是忘记，是有人替我们写好了“记得”。' },
    { n: '你', t: '命运的主人是谁？告诉我！我该去哪里，才能让大家恢复原来的样子？' },
    { n: 'bttp', img: 'bttp_christmas', t: '我也……记不清了。可没有人能逃过命运。连挣扎，也许都早已……被写进去了……' },
    { n: '旁白', t: 'bttp的声音重新变得机械。他举起兵刃，念着骑士的职责，方才那点清醒像雪花一样消失了。莫格伦护着你退到伙伴们身旁。' },
    { n: '你', t: '我不知道“命运的主人”是谁。但如果记忆真的被改过，只有找到他，才有机会救出大家。' },
    { n: 'OCT', img: 'christmas_oct', t: '把我们的记忆改来改去，当玩具吗？！别一个人冲过去。这里连“下一步该干什么”都有人替我们安排好了，先看清他的把戏！' },
    { n: 'Unicorn', img: 'christmas_unicorn', t: '我总觉得这片雪地像一架跷跷板。幸运坐在一头，厄运坐在另一头……可以把它们挪来挪去，却不能凭空少掉一边，对不对？' },
    { n: 'May', img: 'christmas_may', t: '这片地区的命运分配被改动了，但幸运与厄运仍然守恒。如果我们一直沿着他安排的方向，走向同一种运势，失衡就会不断累积。' },
    { n: 'Ace', img: 'christmas_ace', t: '到了临界点，维系它的东西就会撑不住，坍缩。我们可以顺着这条路走，同时记住每一处不合理的细节。不是放弃寻找，是让对方自己露出破绽。' },
    { n: '你', t: '总觉得这个办法有点悬……不过，一边玩，一边留心线索，总比在这里干着急好。那就继续好好享受这场圣诞奇遇吧。我可不会忘记，大家还等着我。' },
    { n: '莫格伦', img: 'glen', t: '高地的雪还很松软。想清楚下一步之前，也可以先去堆个雪人。有时，新的旅伴就藏在最平常的快乐里。' }
  ];
  function story() {
    if (HSACC.inBattle()) return;
    if (!HIGHLAND.fateReady(HSACC.acc())) { HSACC.toast('高地之王试炼历史累计结算伤害达到5000后开放'); return; }
    var modal = document.getElementById('xmas-highland'); if (modal) modal.querySelector('[data-highland-close]').click();
    var done = HIGHLAND.read(HSACC.acc()).fateStory;
    HSCHRISTMAS.dialog(LINES, done ? null : { op: 'highland', args: { a: 'fateStory' } }, function () { HSACC.goHighland(); HSACC.toast('新的线索已记下。格伦高地开放了堆雪人！'); }, 'hl_highland');
  }
  function inviteHTML() {
    var a = HSACC.acc();
    if (HIGHLAND.snowOpen(a)) return '';
    if (HIGHLAND.fateReady(a)) return '<button type="button" class="btn primary" data-helena-story>邀请高地之王同行</button>';
    return '';
  }
  function prompt(bg) {
    var html = bg === 'hl_highland' && HIGHLAND.snowOpen(HSACC.acc()) ? '<button type="button" class="btn primary" data-helena-snow-panel>☃ 来堆雪人吧！</button>' : inviteHTML();
    return html && (bg === 'hl_highland' || bg === 'hl_wonderland') ? '<aside class="helena-next-hint' + (bg === 'hl_highland' ? ' on-highland' : '') + '">' + html + '</aside>' : '';
  }
  function esc(s) { return HSUI.esc(String(s)); }
  function rewardHTML(r) {
    return [['energy','能量'],['exp','经验'],['xmasCandy','拐杖糖'],['snowCrystal','雪晶石']].filter(function (v) { return r[v[0]] > 0; }).map(function (v) { return '<span>' + HSUI.itemIcon(v[0]) + v[1] + ' <b>+' + r[v[0]] + '</b></span>'; }).join('');
  }
  function exchangeHTML(a, unlocked) {
    var I = a.items || {};
    return [{ id: 'essence', k: 'e_cooper', n: '雪精怪的精元', count: 1, note: '孵化8小时获得LV1雪精怪' }, { id: 'stone', k: 'cooperStone', n: '库珀石', count: 100, note: '100个领悟一个隐藏技能；等级上限突破使用永久冻土' }].map(function (s) {
      return '<article class="xmas-good snow-exchange"><div class="xmas-good-title">' + HSUI.itemIcon(s.k) + '<b>' + s.n + ' ×' + s.count + '</b></div><small>' + s.note + '</small><span class="xmas-price">' + HSUI.itemIcon('snowCrystal') + '1 / 份　持有 ' + (I[s.k] || 0) + '</span><div class="xmas-buy"><input type="number" min="1" max="999" step="1" value="1" aria-label="' + s.n + '兑换份数"><button class="btn primary" data-snow-buy="' + s.id + '"' + (!unlocked || !(I.snowCrystal > 0) ? ' disabled' : '') + '>兑换</button></div></article>';
    }).join('');
  }
  function panel(el, a, header) {
    var unlocked = HIGHLAND.snowOpen(a), d = HIGHLAND.snowDay(a, Date.now()), I = a.items || {}, run = HIGHLAND.read(a).snowRun;
    el.innerHTML = header + '<div class="xmas-wallet"><span>' + HSUI.itemIcon('snowCrystal') + '雪晶石 <b>' + (I.snowCrystal || 0) + '</b></span><span>今日奖励局数 <b>' + d.used + ' / 3</b></span></div>' +
      '<div class="xmas-npc-layout snow-activity-layout"><aside class="xmas-npc-side snow-activity-art"><img src="' + SPRITES.cooper + '" alt="库珀菲尔"><b>冰雪魔术师</b><button class="btn ghost" data-snow-highland>前往格伦高地</button></aside><section class="xmas-play"><div class="xmas-scroll snow-activity-info"><article class="xmas-highland-rules"><h3>来堆雪人吧！</h3><p>观察轮廓，把六块拼图放回原位。每局三轮，限时分别为60、50、40秒；每轮都会遇见不同的精灵。</p><p>每天前三局成功可获得能量、经验与拐杖糖，各轮单独结算；此后可无限练习。失败的轮次不会发奖。</p><p>前两轮不会出现库珀一系；第三轮有30%概率出现库珀或库珀菲尔，成功堆好额外获得1个雪晶石。首次游玩的第三轮必定遇见其中一只。</p>' + (!unlocked ? '<p class="snow-lock">完成高地之王累计5000伤害的命运线索续章后开放。</p>' : '') + '</article>' + exchangeHTML(a, unlocked) + '</div><button class="btn primary snow-activity-start" data-helena-snow' + (!unlocked ? ' disabled' : '') + '>' + (run && run.v === 2 && run.round < 3 && run.day === ACC.dayStr(Date.now()) ? '继续这局堆雪人' : d.used >= 3 ? '开始练习' : '开始堆雪人') + '</button></section></div>';
  }
  function openPanel() {
    if (HSACC.inBattle()) return;
    var old = document.getElementById('xmas-snow-activity'); if (old) return;
    var prev = document.activeElement, d = document.createElement('div'); d.id='xmas-snow-activity';d.className='soc-dlg';
    d.innerHTML='<section class="soc-box xmas-knight-box snow-activity-box" role="dialog" aria-modal="true" aria-labelledby="snow-activity-title"></section>';document.body.appendChild(d);
    function close() { if (document.getElementById('helena-snow')) return; d.remove();document.removeEventListener('keydown',key);if(prev&&prev.isConnected)prev.focus({preventScroll:true}); }
    function key(e) {
      if(!d.isConnected){document.removeEventListener('keydown',key);return;}
      if (document.getElementById('helena-snow')) return;
      if(e.key==='Escape'){e.preventDefault();close();}
      if(e.key==='Tab'){var bs=Array.from(d.querySelectorAll('button,input')).filter(function(b){return !b.disabled&&b.getClientRects().length;}),first=bs[0],last=bs[bs.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
    }
    d.addEventListener('click',function(e){if(e.target===d||e.target.closest('[data-snow-activity-close]'))close();});document.addEventListener('keydown',key);
    refreshPanel(); HSCHRISTMAS.gate(d,'正在载入堆雪人活动～',function(){var b=d.querySelector('[data-snow-activity-close]');if(b)b.focus({preventScroll:true});});
  }
  function refreshPanel() {
    HSACC.renderRes(); var d=document.getElementById('xmas-snow-activity');if(!d)return;
    var scroll=d.querySelector('.snow-activity-info'), top=scroll?scroll.scrollTop:0;
    panel(d.querySelector('.snow-activity-box'),HSACC.acc(),'<header class="page-head"><h2 class="sec" id="snow-activity-title">来堆雪人吧！</h2><button type="button" class="btn ghost" data-snow-activity-close aria-label="关闭堆雪人活动">×</button></header>');
    d.querySelector('.snow-activity-info').scrollTop=top;
  }

  function tileSVG(target, k) {
    return '<svg viewBox="' + ((k % 2) * 150) + ' ' + (Math.floor(k / 2) * 100) + ' 150 100" aria-hidden="true"><image href="' + esc(target.img) + '" width="300" height="300" preserveAspectRatio="xMidYMid meet"/></svg>';
  }
  function snow() {
    if (opening || HSACC.inBattle() || document.getElementById('helena-snow')) return;
    opening = true;
    var modal = document.getElementById('xmas-highland'); if (modal) modal.querySelector('[data-highland-close]').click();
    var L = LOADER.show('正在准备雪人拼图～', { delay: 120 });
    HSACC.highlandTx({ a: 'snowStart' }, function (r) {
      HSCHRISTMAS.images(r.run.rounds.map(function (s) { return s.target.img; })).then(function () { opening = false; L.done(function () { playSnow(r); }); }, function () { opening = false; L.close(); HSACC.toast('立绘还没有加载好，请重试；本轮尚未开始计时。'); });
    }, function (err) { opening = false; L.close(); HSACC.toast(err); });
  }
  function playSnow(initial) {
    var run = initial.run, offset = initial.now - Date.now(), answer = new Array(6).fill(-1), selected = -1, busy = false, drag = null, ghost = null, status = '', showingResult = false, autoPaused = false, prev = document.activeElement, timer;
    var d = document.createElement('div'); d.id = 'helena-snow'; d.className = 'soc-dlg'; document.body.appendChild(d);
    function step() { return run.rounds[run.round]; }
    function cleanDrag() { if (ghost) ghost.remove(); ghost = null; drag = null; }
    function close() { if (busy) return; clearInterval(timer); document.removeEventListener('keydown',key); cleanDrag(); d.remove(); refreshPanel(); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); }
    function tx(args, ok) {
      busy = true; autoPaused = false; cleanDrag(); draw();
      HSACC.highlandTx(args, function (r) { if (!d.isConnected) return; busy = false; offset = r.now - Date.now(); run = r.run; HSACC.renderRes(); ok(r); }, function (err) { if (!d.isConnected) return; busy = false; autoPaused = true; status = err; draw(); });
    }
    function submit() {
      if (busy || !step() || step().started == null || showingResult) return;
      tx({ a: 'snowSubmit', id: run.id, round: run.round, answer: answer.slice() }, function () {
        showingResult = true; answer.fill(-1); selected = -1; status = '';
        HSACC.rewardShown(); draw();
        HSREWARD.reveal(d, '.snow-result:last-child .snow-reward-list > span');
      });
    }
    function draw() {
      var s = step(), result = showingResult ? run.rounds[run.round - 1] : null, finished = run.round >= 3, active = s && s.started != null && !showingResult;
      var count = answer.filter(function (n) { return n >= 0; }).length, content;
      if (result || finished) {
        var list = finished ? run.rounds : [result];
        content = '<div class="snow-round-results xmas-scroll">' + list.map(function (v) { return '<article class="snow-result"><img src="' + esc(v.target.img) + '" alt="' + esc(v.target.name) + '"><div><small>第' + (run.rounds.indexOf(v) + 1) + '轮 · ' + (v.success ? '堆好了！' : '时间到，下次再试') + '</small><h3>' + esc(v.target.name) + '</h3><div class="snow-reward-list">' + (rewardHTML(v.reward || {}) || (v.success ? '练习成功 · 本次不发放奖励' : '本轮未获得奖励')) + '</div></div></article>'; }).join('') + '</div>';
      } else if (!active) {
        content = '<div class="snow-ready"><span aria-hidden="true">☃</span><h3>第' + (run.round + 1) + '轮 · ' + esc(s.target.name) + '</h3><p>本轮限时 ' + s.seconds + ' 秒</p><p>拼图没有部位提示，仔细观察轮廓吧。</p>' + (run.round === 2 && s.target.sid === 'cooper' ? '<b>成功堆好可获得雪晶石！</b>' : '') + '</div>';
      } else {
        content = '<div class="snow-game-main"><div class="snow-board' + (count === 6 ? ' complete' : '') + '" aria-label="' + esc(s.target.name) + '的雪人轮廓"><img class="snow-reference" src="' + esc(s.target.img) + '" alt="雪人参考轮廓">' + [0,1,2,3,4,5].map(function (k) { return '<button type="button" class="snow-slot' + (answer[k] >= 0 ? ' filled' : '') + '" data-snow-slot="' + k + '" style="left:' + ((k % 2) * 50) + '%;top:' + (Math.floor(k / 2) * 100 / 3) + '%;width:50%;height:calc(100% / 3)" aria-label="拼图位置' + (k + 1) + '"' + (answer[k] >= 0 || busy ? ' disabled' : '') + '>' + (answer[k] >= 0 ? tileSVG(s.target, k) : '') + '</button>'; }).join('') + '</div><div class="snow-tray" aria-label="打乱的拼图片">' + s.order.map(function (k, i) { var used = answer.indexOf(i) >= 0; return '<button type="button" class="snow-piece' + (selected === i ? ' selected' : '') + '" data-snow-piece="' + i + '" aria-label="拼图片' + (i + 1) + '" aria-pressed="' + (selected === i) + '"' + (used || busy ? ' disabled' : '') + '>' + tileSVG(s.target, k) + '</button>'; }).join('') + '</div></div>';
      }
      d.innerHTML = '<section class="soc-box snow-game-box" role="dialog" aria-modal="true" aria-labelledby="snow-title"><header><div><small>圣诞堆雪人 · ' + (run.rewarded === false || run.rewarded === null && HIGHLAND.snowDone(HSACC.acc(), Date.now()) ? '练习模式' : '奖励局') + '</small><h2 id="snow-title">' + (finished ? '雪地里的新作品' : '来堆雪人吧！') + '</h2></div><div class="snow-round-clock"><b>' + (finished ? '三轮结束' : showingResult ? '第' + run.round + '轮完成' : '第' + (run.round + 1) + '/3轮') + '</b><span data-snow-clock aria-live="off"></span></div><button type="button" class="btn ghost" data-snow-close aria-label="关闭堆雪人"' + (busy ? ' disabled' : '') + '>×</button></header><p class="snow-rules">' + (active ? esc(s.target.name) + ' · 拖动拼图片，或先点拼图、再点轮廓。' : finished ? '每天前三局可领奖，此后仍能无限练习。' : '每轮成功获得能量、经验与拐杖糖；库珀一系额外带来雪晶石。') + '</p>' + content + '<p class="snow-game-status" role="status">' + (busy ? '正在确认……' : status || (active ? '已完成 ' + count + '/6' : '')) + '</p><footer>' + (active ? '<button class="btn ghost" data-snow-reset' + (busy ? ' disabled' : '') + '>重新摆放</button><button class="btn primary" data-snow-finish' + (busy || count < 6 && (!s || Date.now() + offset < s.deadline) ? ' disabled' : '') + '>完成雪人</button>' : finished ? '<button class="btn ghost" data-snow-close>返回活动</button><button class="btn primary" data-snow-again>再玩一局</button>' : showingResult ? '<button class="btn primary" data-snow-next>准备下一轮</button>' : '<button class="btn primary" data-snow-begin' + (busy ? ' disabled' : '') + '>开始本轮</button>') + '</footer></section>';
      tick();
    }
    function tick() {
      if(!d.isConnected){clearInterval(timer);document.removeEventListener('keydown',key);cleanDrag();return;}
      if (busy || showingResult || !step() || step().started == null) return;
      var left = Math.max(0, Math.ceil((step().deadline - Date.now() - offset) / 1000)), el = d.querySelector('[data-snow-clock]');
      if (el) { el.textContent = left + ' 秒'; el.classList.toggle('urgent', left <= 10); }
      if (!left && !autoPaused) submit();
    }
    function place(i, k) {
      if (busy || !step() || step().started == null || showingResult || i < 0 || answer[k] >= 0 || answer.indexOf(i) >= 0) return;
      if (step().order[i] !== k) status = '轮廓对不上，再观察一下。';
      else { answer[k] = i; selected = -1; status = answer.every(function (n) { return n >= 0; }) ? '雪人堆好了！' : ''; }
      draw();
    }
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-snow-close]')) { close(); return; }
      if (busy) return;
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.snowPiece != null) { selected = +b.dataset.snowPiece; status = '已选择拼图片，请找到对应轮廓。'; draw(); return; }
      if (b.dataset.snowSlot != null) { place(selected, +b.dataset.snowSlot); return; }
      if (b.hasAttribute('data-snow-reset')) { answer.fill(-1); selected = -1; status = ''; draw(); return; }
      if (b.hasAttribute('data-snow-next')) { showingResult = false; draw(); return; }
      if (b.hasAttribute('data-snow-begin')) { tx({ a: 'snowBegin', id: run.id, round: run.round }, function () { draw(); }); return; }
      if (b.hasAttribute('data-snow-finish')) { submit(); return; }
      if (b.hasAttribute('data-snow-again')) { close(); snow(); }
    });
    d.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-snow-piece]'); if (b && !b.disabled && !busy && e.button === 0) { drag = { id: e.pointerId, i: +b.dataset.snowPiece, x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); } });
    d.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; if (!ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { ghost = document.createElement('div'); ghost.className = 'snow-drag'; ghost.innerHTML = tileSVG(step().target, step().order[drag.i]); document.body.appendChild(ghost); } if (ghost) { e.preventDefault(); ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; } });
    d.addEventListener('pointerup', function (e) { if (!drag || e.pointerId !== drag.id) return; var i = drag.i, moved = !!ghost, hit = document.elementFromPoint(e.clientX, e.clientY), slot = hit && hit.closest('[data-snow-slot]'); cleanDrag(); if (moved) { e.preventDefault(); if (slot) place(i, +slot.dataset.snowSlot); } });
    d.addEventListener('pointercancel', cleanDrag);
    function key(e) { if(!d.isConnected){document.removeEventListener('keydown',key);return;} if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } if (e.key === 'Tab') { var bs = Array.from(d.querySelectorAll('button:not(:disabled)')), first = bs[0], last = bs[bs.length-1]; if(!first)return; if(!d.contains(document.activeElement)){e.preventDefault();first.focus();}else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } }
    document.addEventListener('keydown',key);
    draw(); timer = setInterval(tick, 200); d.querySelector('[data-snow-close]').focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-helena-story]')) story();
    else if (e.target.closest('[data-helena-snow-panel]')) { var modal = document.getElementById('xmas-highland'); if (modal) modal.querySelector('[data-highland-close]').click(); HSACC.goChristmas('snow'); }
    else if (e.target.closest('[data-helena-snow]')) snow();
    else if (e.target.closest('[data-snow-highland]')) {var activity=document.getElementById('xmas-snow-activity');if(activity)activity.querySelector('[data-snow-activity-close]').click();HSACC.goHighland();}
    else { var b = e.target.closest('[data-snow-buy]'); if (!b || b.disabled) return; var n = Number(b.closest('.snow-exchange').querySelector('input').value); b.disabled = true;
      HSACC.highlandTx({ a: 'snowBuy', id: b.dataset.snowBuy || 'essence', n: n }, function (r) { refreshPanel(); HSACC.toast('获得' + HSACC.itemName(r.k) + ' ×' + r.n); }, function (err) { b.disabled = false; HSACC.toast(err); });
    }
  });
  return { story: story, snow: snow, openPanel: openPanel, panel: panel, inviteHTML: inviteHTML, prompt: prompt };
})();
