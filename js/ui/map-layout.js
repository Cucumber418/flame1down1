/* 主页面共用顶栏以下的剩余视口；顶栏、全屏及设备旋转均重新测量。 */
(function () {
  'use strict';
  var body = document.body, root = document.documentElement;
  var page = document.getElementById('pg-explore'), inventory = document.getElementById('pg-items'), social = document.getElementById('pg-social'), log = document.getElementById('pg-log'), christmas = document.getElementById('pg-christmas'), header = document.querySelector('.topbar');
  var world = document.getElementById('dock-world'), dock = document.getElementById('dock-content');
  var frame = 0, was = false;
  function prop(key, value) { if (body.style.getPropertyValue(key) !== value) body.style.setProperty(key, value); }
  function sync() {
    frame = 0;
    var visitingEstate = !social.hidden && social.querySelector('.visit-farm-page, .visit-home-page');
    var star = page.querySelector('.star-map-page'), home = visitingEstate || (!world.hidden && world.querySelector('.home-page')) || page.querySelector('.home-page'), ship = page.querySelector('.ship-map-page');
    var planet = (!world.hidden && world.querySelector('.planet-map-page')) || page.querySelector('.planet-map-page');
    var challenges = page.querySelector('.challenge-page'), interior = page.querySelector('.ship-interior, .trade-page');
    var arena = document.getElementById('pg-arena'), competitive = arena && !arena.hidden;
    var activity = !!christmas && !christmas.hidden;
    var items = !inventory.hidden, journal = !log.hidden, socialMain = !social.hidden && !visitingEstate, exploring = !page.hidden;
    var target = !world.hidden ? world : competitive ? arena : activity ? christmas : journal ? log : !social.hidden ? social : items ? inventory : page;
    var on = !body.classList.contains('no-acc') && (!world.hidden || competitive || activity || journal || socialMain || items || !!visitingEstate || (exploring && !!(star || home || ship || planet || challenges || interior))) && !body.classList.contains('battle-active');
    var map = on && (competitive || visitingEstate && target === social ||
      !target.closest('#dock-content') && !!target.querySelector('.ship-interior, .planet-map-stage, .star-map-page, .home-page'));
    flag('scene-page-active', on);
    flag('map-dock-active', !!map);
    flag('arena-page-active', on && competitive);
    flag('challenge-page-active', on && exploring && !!challenges);
    flag('star-map-active', on && exploring && !!star);
    flag('home-page-active', on && (!!visitingEstate || exploring || !world.hidden) && !!home);
    flag('ship-page-active', on && exploring && !!ship);
    flag('storage-active', on && items);
    flag('planet-map-active', on && (exploring || !world.hidden) && !!planet);
    flag('farm-page-active', on && (!!visitingEstate || exploring || !world.hidden) && !!home && home.classList.contains('farm-page'));
    flag('christmas-page-active', on && activity);
    flag('log-page-active', on && journal);
    flag('social-page-active', on && socialMain);
    if (!on || !home) flag('home-compact', false);
    if (!on) { was = false; return; }
    if (!was) HSVIEW.to(0, 0);
    was = true;
    var estate = window.HSESTATE && HSESTATE.dimensions();
    var full = estate ? estate.height : window.visualViewport ? visualViewport.height : root.clientHeight;
    prop('--scene-full-height', full + 'px');
    var height = map ? Math.max(0, full - (estate ? 0 : target.getBoundingClientRect().top)) :
      estate ? Math.max(0, full - document.getElementById('mainnav').offsetHeight) : HSVIEW.available(target, full);
    if (!target.closest('#dock-content')) prop('--scene-view-height', height + 'px');
    if (dock.firstElementChild) {
      var value = HSVIEW.available(dock.firstElementChild, full) + 'px';
      if (dock.style.getPropertyValue('--scene-view-height') !== value) dock.style.setProperty('--scene-view-height', value);
    }
    if (items) {
      var grid = inventory.querySelector('.ib-grid');
      if (grid && window.HSACC) {
        var sizing = getComputedStyle(grid), gap = parseFloat(sizing.gap);
        var tileWidth = parseFloat(sizing.getPropertyValue('--storage-cell-width')), tileHeight = parseFloat(sizing.getPropertyValue('--storage-cell-height'));
        var cols = Math.max(1, Math.min(12, Math.floor((grid.clientWidth + gap) / (tileWidth + gap))));
        var rows = Math.max(1, Math.floor((grid.clientHeight + gap) / (tileHeight + gap)));
        HSACC.layoutItems(cols, rows);
      }
    }
    if (planet && !visitingEstate) {
      prop('--planet-scene-height', planet.querySelector('.wf-scene').clientHeight + 'px');
    }
    if (star && !visitingEstate) {
      var map = star.querySelector('.mayar-planets');
      if (map) prop('--star-planet-max', Math.max(36, Math.min(112, map.clientHeight * .18)) + 'px');
    }
    if (home) sizeHome(home);
    var panelHome = dock.querySelector('.home-page');
    if (panelHome && panelHome !== home) sizeHome(panelHome);
  }
  function sizeHome(home) {
    var stage = home.querySelector('.base-stage');
    var ratio = home.matches('.farm-page, .nursery-page, .forge-room-page') ? 1672 / 941 : 1400 / 817;
    var width = Math.max(0, Math.min(stage.clientWidth, stage.clientHeight * ratio));
    if (home.closest('#dock-content')) {
      if (home.style.getPropertyValue('--home-room-width') !== width + 'px') home.style.setProperty('--home-room-width', width + 'px');
      if (home.style.getPropertyValue('--home-room-height') !== width / ratio + 'px') home.style.setProperty('--home-room-height', width / ratio + 'px');
      if (!world.querySelector('.home-page')) flag('home-compact', width / ratio < 330);
    } else {
      prop('--home-room-width', width + 'px');
      prop('--home-room-height', width / ratio + 'px');
      flag('home-compact', width / ratio < 330);
    }
  }
  function flag(key, on) { if (body.classList.contains(key) !== on) body.classList.toggle(key, on); }
  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  observer.observe(page, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  observer.observe(world, { attributes: true, attributeFilter: ['hidden'], childList: true });
  observer.observe(dock, { childList: true });
  observer.observe(inventory, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  observer.observe(social, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  if (christmas) observer.observe(christmas, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  observer.observe(document.getElementById('pg-arena'), { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  observer.observe(log, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true });
  observer.observe(body, { attributes: true, attributeFilter: ['class', 'style'] });
  observer.observe(header, { childList: true, subtree: true });
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(header);
  window.addEventListener('resize', schedule);
  if (window.visualViewport) visualViewport.addEventListener('resize', schedule);
  sync();
})();
