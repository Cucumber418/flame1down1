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
    if (HIGHLAND.snowOpen(a)) return '<button type="button" class="btn' + (HIGHLAND.snowDone(a, Date.now()) ? ' ghost' : ' primary') + '" data-helena-snow' + (HIGHLAND.snowDone(a, Date.now()) ? ' disabled' : '') + '>' + (HIGHLAND.snowDone(a, Date.now()) ? '今天已获得库珀' : '☃ 来堆雪人吧！') + '</button>';
    if (HIGHLAND.fateReady(a)) return '<button type="button" class="btn primary" data-helena-story>邀请高地之王同行</button>';
    return '';
  }
  function prompt(bg) { var html = inviteHTML(); return html && (bg === 'hl_highland' || bg === 'hl_wonderland' && !HIGHLAND.snowOpen(HSACC.acc())) ? '<aside class="helena-next-hint">' + html + '</aside>' : ''; }
  var SHAPES = [
    '<path d="M5 60Q28 62 37 35L50 52 63 35Q72 62 95 60L78 85 59 77 50 88 40 77 21 85Z"/>',
    '<path d="M30 8Q50 22 70 8L65 57 82 91 60 82 50 93 40 82 18 91 35 57Z"/>',
    '<path d="M23 90Q37 57 8 5 44 28 50 51 65 25 92 5 65 64 77 90Z"/>',
    '<g fill="#009bd2"><ellipse cx="30" cy="48" rx="13" ry="37"/><ellipse cx="70" cy="48" rx="13" ry="37"/></g><path d="M43 88q1 10 7 3 7 7 8-3" fill="none"/>',
    '<path d="M91 64 5 15 25 55 75 82Z" fill="#0299d0"/>',
    '<path d="M9 64 91 25 97 51 24 83Z" fill="#0299d0"/>'
  ];
  var ZONES = [[8,83,84,16],[34,53,32,30],[22,0,56,30],[34,30,32,23],[4,53,30,30],[66,53,30,30]];
  function partSVG(k) { return '<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="#dbfaff" stroke="#793a32" stroke-width="4" stroke-linejoin="round">' + SHAPES[k] + '</g></svg>'; }
  function snow() {
    if (opening || HSACC.inBattle() || document.getElementById('helena-snow')) return;
    opening = true;
    var modal = document.getElementById('xmas-highland'); if (modal) modal.querySelector('[data-highland-close]').click();
    HSACC.highlandTx({ a: 'snowStart' }, function (r) { opening = false; playSnow(r.run); }, function (err) { opening = false; HSACC.toast(err); });
  }
  function playSnow(run) {
    var d = document.createElement('div'), answer = new Array(6).fill(-1), selected = -1, busy = false, drag = null, ghost = null, status = '', prev = document.activeElement;
    d.id = 'helena-snow'; d.className = 'soc-dlg'; document.body.appendChild(d);
    function cleanDrag() { if (ghost) ghost.remove(); ghost = null; drag = null; }
    function close() { if (busy) return; cleanDrag(); d.remove(); if (prev && prev.isConnected) prev.focus({ preventScroll: true }); }
    function draw() {
      var count = answer.filter(function (n) { return n >= 0; }).length;
      d.innerHTML = '<section class="soc-box snow-game-box" role="dialog" aria-modal="true" aria-labelledby="snow-title"><header><div><small>格伦高地 · 每日小乐趣</small><h2 id="snow-title">来堆雪人吧！</h2></div><button type="button" class="btn ghost" data-snow-close aria-label="关闭堆雪人">×</button></header><p class="snow-rules">拖动部件到对应位置，或先点部件、再点轮廓。完成后获得1只LV10库珀，每天1次。</p><div class="snow-game-main"><div class="snow-board' + (count === 6 ? ' complete' : '') + '" aria-label="库珀雪人轮廓"><img class="snow-reference" src="' + PRE_SPRITES.cooper_s1 + '" alt="参考库珀造型堆出雪人">' + ZONES.map(function (z, k) { return '<button type="button" class="snow-slot' + (answer[k] >= 0 ? ' filled' : '') + '" data-snow-slot="' + k + '" style="left:' + z[0] + '%;top:' + z[1] + '%;width:' + z[2] + '%;height:' + z[3] + '%" aria-label="放置' + HIGHLAND.SNOW_PARTS[k] + '"' + (answer[k] >= 0 ? ' disabled' : '') + '>' + (answer[k] >= 0 ? partSVG(k) : '<span>' + HIGHLAND.SNOW_PARTS[k] + '</span>') + '</button>'; }).join('') + '</div><div class="snow-tray" aria-label="雪人部件">' + run.order.map(function (k, i) { var used = answer.indexOf(i) >= 0; return '<button type="button" class="snow-piece' + (selected === i ? ' selected' : '') + '" data-snow-piece="' + i + '" aria-pressed="' + (selected === i) + '"' + (used || busy ? ' disabled' : '') + '>' + partSVG(k) + '<b>' + HIGHLAND.SNOW_PARTS[k] + (used ? ' ✓' : '') + '</b></button>'; }).join('') + '</div></div><p class="snow-game-status" role="status" aria-live="polite">' + (busy ? '库珀正从雪里醒来……' : status || '已完成 ' + count + '/6') + '</p><footer><button type="button" class="btn ghost" data-snow-reset' + (busy ? ' disabled' : '') + '>重新堆</button><button type="button" class="btn primary" data-snow-finish' + (count < 6 || busy ? ' disabled' : '') + '>完成雪人</button></footer></section>';
    }
    function place(i, k) {
      if (busy || i < 0 || answer[k] >= 0 || answer.indexOf(i) >= 0) return;
      if (run.order[i] !== k) status = '这块部件似乎不适合这里，再试试吧。';
      else { answer[k] = i; selected = -1; status = answer.every(function (n) { return n >= 0; }) ? '雪人堆好了！它好像正眨着眼睛。' : ''; }
      draw();
    }
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-snow-close]')) { close(); return; }
      if (busy) return;
      var b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.snowPiece != null) { selected = +b.dataset.snowPiece; status = '已选择' + HIGHLAND.SNOW_PARTS[run.order[selected]] + '，请点击对应轮廓。'; draw(); return; }
      if (b.dataset.snowSlot != null) { place(selected, +b.dataset.snowSlot); return; }
      if (b.hasAttribute('data-snow-reset')) { answer.fill(-1); selected = -1; status = ''; draw(); return; }
      if (b.hasAttribute('data-snow-finish') && answer.every(function (n) { return n >= 0; })) {
        busy = true; cleanDrag(); draw();
        HSACC.highlandTx({ a: 'snowClaim', id: run.id, answer: answer.slice() }, function () { busy = false; close(); HSACC.goHighland(); HSACC.toast('雪人醒来了！获得LV10库珀。'); }, function (err) { busy = false; status = err; draw(); });
      }
    });
    d.addEventListener('pointerdown', function (e) { var b = e.target.closest('[data-snow-piece]'); if (b && !b.disabled && !busy && e.button === 0) { drag = { id: e.pointerId, i: +b.dataset.snowPiece, x: e.clientX, y: e.clientY }; b.setPointerCapture(e.pointerId); } });
    d.addEventListener('pointermove', function (e) { if (!drag || e.pointerId !== drag.id) return; if (!ghost && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { ghost = document.createElement('div'); ghost.className = 'snow-drag'; ghost.innerHTML = partSVG(run.order[drag.i]); document.body.appendChild(ghost); } if (ghost) { e.preventDefault(); ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; } });
    d.addEventListener('pointerup', function (e) { if (!drag || e.pointerId !== drag.id) return; var i = drag.i, moved = !!ghost, hit = document.elementFromPoint(e.clientX, e.clientY), slot = hit && hit.closest('[data-snow-slot]'); cleanDrag(); if (moved) { e.preventDefault(); if (slot) place(i, +slot.dataset.snowSlot); } });
    d.addEventListener('pointercancel', cleanDrag);
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') { var bs = Array.from(d.querySelectorAll('button:not(:disabled)')), first = bs[0], last = bs[bs.length-1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } } });
    draw(); d.querySelector('[data-snow-close]').focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) { if (e.target.closest('[data-helena-story]')) story(); else if (e.target.closest('[data-helena-snow]')) snow(); });
  return { story: story, snow: snow, inviteHTML: inviteHTML, prompt: prompt };
})();
