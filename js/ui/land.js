/* 手持设备用同一个游戏页面，按桌面视口比例显示。 */
(function () {
  'use strict';
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var stage = document.getElementById('landscape-stage');
  if (!stage) {
    if (window !== window.top) {
      if (window.frameElement?.id === 'landscape-game') window.HSHOMESCREEN = window.parent.HSHOMESCREEN;
      return;
    }
    var handheld = ios || /Android/i.test(ua) ||
      (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100);
    if (handheld) {
      document.documentElement.dataset.landscapeRedirect = '1';
      document.documentElement.style.visibility = 'hidden';
      var shell = new URL('landscape.html', location.href);
      shell.search = location.search;
      shell.hash = location.hash;
      location.replace(shell.href);
    }
    return;
  }

  var frame = document.getElementById('landscape-game'), prompt = document.getElementById('rotate-device');
  var portrait = matchMedia('(orientation: portrait)');
  var gameWidth = Number(frame.getAttribute('width')), gameHeight = Number(frame.getAttribute('height'));
  var install = document.getElementById('ios-install'), guide = document.getElementById('ios-install-guide');
  if (ios && !navigator.standalone && !matchMedia('(display-mode: standalone)').matches) {
    window.HSHOMESCREEN = function () { if (!guide.open) guide.showModal(); };
    var seen = false;
    try { seen = sessionStorage.getItem('hs-ios-install-dismissed') === '1'; } catch (e) {}
    install.hidden = seen;
    document.getElementById('ios-install-open').addEventListener('click', window.HSHOMESCREEN);
    function dismissInstall() {
      install.hidden = true;
      try { sessionStorage.setItem('hs-ios-install-dismissed', '1'); } catch (e) {}
    }
    document.getElementById('ios-install-dismiss').addEventListener('click', dismissInstall);
    guide.addEventListener('close', dismissInstall);
  }
  var viewport = window.visualViewport;
  function sync() {
    if (viewport) {
      stage.style.setProperty('--visible-left', viewport.offsetLeft + 'px');
      stage.style.setProperty('--visible-top', viewport.offsetTop + 'px');
      stage.style.setProperty('--visible-width', viewport.width + 'px');
      stage.style.setProperty('--visible-height', viewport.height + 'px');
    }
    var blocked = portrait.matches;
    prompt.hidden = !blocked;
    stage.classList.toggle('awaiting-rotation', blocked);
    frame.inert = blocked;
    if (blocked) {
      if (document.activeElement === frame) frame.blur();
      return;
    }
    var area = stage.getBoundingClientRect();
    stage.style.setProperty('--game-scale', Math.min(area.width / gameWidth, area.height / gameHeight));
    if (!frame.hasAttribute('src')) {
      var game = new URL('index.html', location.href);
      game.search = location.search;
      game.hash = location.hash;
      frame.src = game.href;
    }
  }
  if (portrait.addEventListener) portrait.addEventListener('change', sync); else portrait.addListener(sync);
  if (viewport) {
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
  }
  if (window.ResizeObserver) new ResizeObserver(sync).observe(stage);
  else window.addEventListener('resize', sync);
  sync();
})();
