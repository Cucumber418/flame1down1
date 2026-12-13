/* 剧情与回顾各占一屏；切页、横屏和窗口变化时重新测量。 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement, frame = 0;
  function prop(k, v) { if (body.style.getPropertyValue(k) !== v) body.style.setProperty(k, v); }
  function sync() {
    frame = 0;
    var stage = document.getElementById('vn'), page = document.getElementById('pg-explore'), archive = !page.hidden && page.querySelector('.archive-page');
    var fighting = body.classList.contains('battle-active'), on = !!stage && !stage.closest('[hidden]') && !fighting;
    var reviewing = !!archive && !archive.closest('#dock-content') && !fighting;
    if (body.classList.contains('story-active') !== on) { body.classList.toggle('story-active', on); if (on) HSVIEW.to(0, 0); }
    if (body.classList.contains('archive-active') !== reviewing) { body.classList.toggle('archive-active', reviewing); if (reviewing) HSVIEW.to(0, 0); }
    if (!on && body.classList.contains('story-short')) body.classList.remove('story-short');
    if (!on && !reviewing) return;
    if (HSVIEW.y()) HSVIEW.to(0, 0);
    var zoom = parseFloat(body.style.zoom) || 1;
    var full = parseFloat(body.style.getPropertyValue('--game-view-height')) || (window.visualViewport ? visualViewport.height : root.clientHeight) / zoom;
    var height = HSVIEW.available(on ? stage : archive, full), prefix = on ? '--story-' : '--archive-';
    prop(prefix + 'full-height', full + 'px');
    prop(prefix + 'view-height', height + 'px');
    if (on) body.classList.toggle('story-short', height < 400);
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  ['pg-explore', 'onboard'].forEach(function (id) { var host = document.getElementById(id); if (host) observer.observe(host, { childList: true, attributes: true, attributeFilter: ['hidden'] }); });
  observer.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
  var top = document.querySelector('.topbar'); if (top && window.ResizeObserver) new ResizeObserver(schedule).observe(top);
  window.addEventListener('resize', schedule);
  window.addEventListener('scroll', schedule, { passive: true });
  if (window.visualViewport) visualViewport.addEventListener('resize', schedule);
  schedule();
})();
