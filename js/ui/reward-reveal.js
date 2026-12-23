/* 奖励依照画面上的顺序逐项展开。 */
var HSREWARD = (function () {
  'use strict';
  function reveal(container, selector, options) {
    var onReveal = options && options.onReveal, combat = options && options.combat, startIndex = options && options.startIndex || 0;
    var rows = Array.from(container.querySelectorAll(selector)), index = 0;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!rows.length) return;
    rows.forEach(function (row) { row.classList.add('reward-pending'); });
    var gap = Math.max(105, Math.min(205, 2600 / rows.length));
    function next() {
      if (!container.isConnected || !container.contains(rows[index])) return;
      var row = rows[index++];
      row.classList.remove('reward-pending');
      var active = !document.hidden && !container.closest('[hidden]');
      if (active && !reduced) row.classList.add('reward-arrived');
      if (onReveal) onReveal(row, active && !reduced);
      if (active && window.HSAUDIO) HSAUDIO.rewardFx(startIndex + index - 1, combat);
      if (index < rows.length) setTimeout(next, gap);
    }
    setTimeout(next, 80);
  }
  return { reveal:reveal };
})();
