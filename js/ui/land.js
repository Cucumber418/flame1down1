/* 手持设备用同一个游戏页面，按桌面视口比例显示。 */
(function () {
  'use strict';
  var stage = document.getElementById('landscape-stage');
  if (!stage) {
    if (window !== window.top) return;
    var ua = navigator.userAgent;
    var handheld = /Android|iPhone|iPad|iPod/i.test(ua) ||
      (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) ||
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
  function sync() {
    var blocked = portrait.matches;
    prompt.hidden = !blocked;
    stage.classList.toggle('awaiting-rotation', blocked);
    frame.inert = blocked;
    if (blocked) {
      if (document.activeElement === frame) frame.blur();
      return;
    }
    stage.style.setProperty('--game-scale', Math.min(stage.clientWidth / gameWidth, stage.clientHeight / gameHeight));
    if (!frame.hasAttribute('src')) {
      var game = new URL('index.html', location.href);
      game.search = location.search;
      game.hash = location.hash;
      frame.src = game.href;
    }
  }
  if (portrait.addEventListener) portrait.addEventListener('change', sync); else portrait.addListener(sync);
  if (window.ResizeObserver) new ResizeObserver(sync).observe(stage);
  else window.addEventListener('resize', sync);
  sync();
})();
