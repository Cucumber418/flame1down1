/* 剧情占用顶栏下的剩余画面；切页、横屏和窗口变化时重新测量。 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement, frame = 0;
  function prop(k, v) { if (body.style.getPropertyValue(k) !== v) body.style.setProperty(k, v); }
  function sync() {
    frame = 0;
    var stage = document.getElementById('vn'), on = !!stage && !stage.closest('[hidden]') && !body.classList.contains('battle-active');
    if (body.classList.contains('story-active') !== on) { body.classList.toggle('story-active', on); if (on) HSVIEW.to(0, 0); }
    if (!on) { if (body.classList.contains('story-short')) body.classList.remove('story-short'); return; }
    var zoom = parseFloat(body.style.zoom) || 1;
    var full = parseFloat(body.style.getPropertyValue('--game-view-height')) || (window.visualViewport ? visualViewport.height : root.clientHeight) / zoom;
    var height = Math.max(0, full - HSVIEW.top(stage) - 10);
    prop('--story-full-height', full + 'px');
    prop('--story-view-height', height + 'px');
    body.classList.toggle('story-short', height < 400);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  ['pg-explore', 'onboard'].forEach(function (id) { var host = document.getElementById(id); if (host) observer.observe(host, { childList: true, attributes: true, attributeFilter: ['hidden'] }); });
  observer.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
  var top = document.querySelector('.topbar'); if (top && window.ResizeObserver) new ResizeObserver(schedule).observe(top);
  window.addEventListener('resize', schedule);
  if (window.visualViewport) visualViewport.addEventListener('resize', schedule);
  schedule();
})();
