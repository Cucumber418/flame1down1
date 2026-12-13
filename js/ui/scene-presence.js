/* 场景成员由社交连接同步。切到功能面板或对战时，玩家仍停留在上一个场景。 */
(function () {
  'use strict';
  var A = window.HSACC, social = window.HSSOCIAL, esc = HSUI.esc;
  var roots = ['pg-social','dock-world','pg-explore','pg-arena'].map(function (id) { return document.getElementById(id); });
  var scene = 'ship:鄂州', sent = '', reportedAt = 0, crew = null, frame = 0;
  var renderedStage = null, renderedKey = '';

  function activeStage() {
    if (document.body.classList.contains('battle-active') || document.body.classList.contains('story-fight')) return null;
    for (var i = 0; i < roots.length; i++) {
      if (roots[i].hidden) continue;
      var stage = roots[i].querySelector('[data-crew-scene]:not([hidden] *)');
      if (stage) return stage;
    }
    return null;
  }

  function draw(stage) {
    if (stage.classList.contains('editing')) return;
    var host = stage.querySelector('[data-crew-slot]') || stage;
    var acc = A.acc(), id = window.CLOUD && CLOUD.user();
    var players = [{ user:id, name:acc.name, gender:A.gender(), outfit:WARDROBE.outfit(acc) }];
    if (crew && crew.scene === scene) players.push(...crew.players.filter(function (p) { return p.user !== id; }));
    var key = JSON.stringify(players);
    var layer = host.querySelector(':scope > .scene-crew');
    if (renderedStage === stage && renderedKey === key && layer) return;
    renderedStage = stage; renderedKey = key;
    if (!layer) {
      layer = document.createElement('div'); layer.className = 'scene-crew';
      layer.setAttribute('role', 'group'); layer.setAttribute('aria-label', '同场景船员');
      host.appendChild(layer);
    }
    var scroll = layer.scrollLeft;
    layer.innerHTML = players.map(function (p, i) {
      return '<div class="scene-player' + (i ? '' : ' scene-player-self') + '" data-scene-player="' + esc(p.user || 'local') + '">' +
        '<div class="scene-player-figure">' + HSWARDROBE.figureHTML(p, p.outfit) + '</div><b title="' + esc(p.name) + '">' + esc(p.name) + '</b></div>';
    }).join('');
    var crowded = players.length > (stage.classList.contains('estate-stage') ? 3 : 4);
    layer.classList.toggle('crowded', crowded);
    if (crowded) layer.tabIndex = 0; else layer.removeAttribute('tabindex');
    layer.scrollLeft = scroll;
  }

  function sync() {
    frame = 0;
    if (!A.ready()) return;
    var stage = activeStage();
    if (stage && scene !== stage.dataset.crewScene) { scene = stage.dataset.crewScene; crew = null; }
    var now = Date.now();
    if (social && (scene !== sent || now - reportedAt >= 8000) && social.reportScene(scene)) {
      sent = scene; reportedAt = now;
    }
    if (stage) draw(stage);
  }

  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  roots.concat(document.getElementById('battle')).forEach(function (root) {
    observer.observe(root, { attributes:true, attributeFilter:['hidden'], childList:true, subtree:true });
  });
  document.addEventListener('click', schedule);
  document.addEventListener('visibilitychange', schedule);
  setInterval(schedule, 1000);
  window.HSSCENE = {
    online:function () { sent = ''; schedule(); },
    offline:function () { sent = ''; crew = null; schedule(); },
    receive:function (message) {
      if (message.scene !== scene || !Array.isArray(message.players)) return;
      crew = message; schedule();
    }
  };
  var initial = social && social.initialSceneCrew();
  if (initial) HSSCENE.receive(initial);
  schedule();
})();
