/* 召唤页使用顶栏下方的剩余视口，旋转屏幕后重新测量。 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement, page = document.getElementById('pg-explore'), frame = 0;
  function prop(k, v) { if (body.style.getPropertyValue(k) !== v) body.style.setProperty(k, v); }
  function sync() {
    frame = 0;
    var panel = !page.hidden && page.querySelector('.summon-page'), on = !!panel && !body.classList.contains('battle-active');
    if (body.classList.contains('summon-active') !== on) { body.classList.toggle('summon-active', on); if (on) HSVIEW.to(0, 0); }
    if (!on) return;
    var zoom = parseFloat(body.style.zoom) || 1;
    var full = parseFloat(body.style.getPropertyValue('--game-view-height')) || (window.visualViewport ? visualViewport.height : root.clientHeight) / zoom;
    prop('--summon-full-height', full + 'px');
    prop('--summon-view-height', Math.max(0, full - HSVIEW.top(panel) - 10) + 'px');
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  observer.observe(page, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  observer.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
  var top = document.querySelector('.topbar'); if (top && window.ResizeObserver) new ResizeObserver(schedule).observe(top);
  window.addEventListener('resize', schedule);
  if (window.visualViewport) visualViewport.addEventListener('resize', schedule);
  schedule();
})();
