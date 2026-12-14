/* 场景成员和移动目的地由社交连接同步。面板或战斗开启时，玩家仍留在原场景。 */
(function () {
  'use strict';
  var A = window.HSACC, social = window.HSSOCIAL, esc = HSUI.esc;
  var roots = ['pg-social','dock-world','pg-explore','pg-arena'].map(function (id) { return document.getElementById(id); });
  var members = new WeakMap(), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var scene = 'ship:鄂州', sent = '', reportedAt = 0, crew = null, frame = 0;
  var account = null, ownPos = null, pending = false, lastMove = -Infinity, moveTimer;
  var ui = 'button, a, input, select, textarea, label, [role="button"], [role="dialog"], [contenteditable], .planet-map-heading, .ship-scene-heading, .scene-player';

  function clamp(n, low, high) { return Math.max(low, Math.min(high, n)); }
  function coordinate(n) { return Math.round(clamp(n, 0, 1) * 10000) / 10000; }
  function valid(pos) {
    return pos && Number.isFinite(pos.x) && pos.x >= 0 && pos.x <= 1 && Number.isFinite(pos.y) && pos.y >= 0 && pos.y <= 1;
  }

  function activeStage() {
    if (document.body.classList.contains('battle-active') || document.body.classList.contains('story-fight')) return null;
    for (var i = 0; i < roots.length; i++) {
      if (roots[i].hidden) continue;
      var stage = roots[i].querySelector('[data-crew-scene]:not([hidden] *)');
      if (stage) return stage;
    }
    return null;
  }

  function spawn(user) {
    var hash = 0;
    for (var i = 0; i < user.length; i++) hash = (hash * 31 + user.charCodeAt(i)) >>> 0;
    return { x: .24 + (hash % 53) / 100, y: .68 + (Math.floor(hash / 53) % 20) / 100 };
  }

  function plane(stage, layer) {
    var width = layer.clientWidth, height = layer.clientHeight;
    var field = stage.dataset.crewBg && stage.querySelector('.wf-scene'), bg = field && field.querySelector('.wf-bg');
    var grounded = bg && SCENE_MOTION.kind('', 0, stage.dataset.crewBg) === 'ground';
    var view = grounded && { w:field.clientWidth, h:field.clientHeight, iw:bg.naturalWidth, ih:bg.naturalHeight, flip:bg.classList.contains('flip') };
    return {
      width: width, height: height,
      floor: function (x) {
        if (!view || !view.w || !view.h || !view.iw || !view.ih) return 0;
        var ix = (layer.offsetLeft + x * width - field.offsetLeft) / view.w * 100;
        var top = field.offsetTop - layer.offsetTop + SCENE_MOTION.floor(stage.dataset.crewBg, ix, view) * view.h / 100;
        return clamp(top, 0, Math.max(0, height - 24));
      }
    };
  }

  function rotated() { return document.body.classList.contains('estate-rotated'); }
  function localPoint(layer, clientX, clientY) {
    var r = layer.getBoundingClientRect();
    return rotated()
      ? { x:(clientY - r.top) * layer.clientWidth / r.height, y:(r.right - clientX) * layer.clientHeight / r.width }
      : { x:(clientX - r.left) * layer.clientWidth / r.width, y:(clientY - r.top) * layer.clientHeight / r.height };
  }
  function feet(el, layer) {
    var r = el.getBoundingClientRect();
    return rotated() ? localPoint(layer, r.left, (r.top + r.bottom) / 2) : localPoint(layer, (r.left + r.right) / 2, r.bottom);
  }
  function pixels(point, view) {
    var floor = view.floor(point.x);
    return { x:point.x * view.width, y:floor + point.y * (view.height - floor) };
  }

  function place(member, layer, point, view) {
    var moved = member.pos && (member.pos.x !== point.x || member.pos.y !== point.y);
    var dest = pixels(point, view), el = member.el;
    var left = Math.round(dest.x * 100) / 100, top = Math.round(dest.y * 100) / 100;
    member.pos = point;
    if (parseFloat(el.style.left) === left && parseFloat(el.style.top) === top) return;
    var previous = moved && !reducedMotion.matches ? feet(el, layer) : null;
    if (member.anim) member.anim.cancel();
    el.classList.remove('walking');
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.zIndex = Math.round(dest.y);
    if (!previous || !el.animate || Math.hypot(dest.x - previous.x, dest.y - previous.y) < 2) return;
    var dx = previous.x - dest.x, dy = previous.y - dest.y;
    var anim = el.animate([{ transform:'translate(' + dx + 'px,' + dy + 'px)' }, { transform:'translate(0,0)' }],
      { duration: clamp(Math.hypot(dx, dy) * 3.6, 170, 1350), easing:'linear' });
    member.anim = anim;
    el.classList.add('walking');
    anim.onfinish = function () { el.classList.remove('walking'); member.anim = null; };
  }

  function crewLayer(stage) {
    var host = stage.querySelector('[data-crew-slot]') || stage;
    var layer = host.querySelector(':scope > .scene-crew');
    if (!layer) {
      layer = document.createElement('div'); layer.className = 'scene-crew';
      layer.setAttribute('role', 'group'); layer.setAttribute('aria-label', '同场景船员');
      host.appendChild(layer);
      members.set(layer, new Map());
    }
    return layer;
  }

  function draw(stage) {
    if (stage.classList.contains('editing')) return;
    var layer = crewLayer(stage), view = plane(stage, layer);
    if (!view.width || !view.height) return;
    var acc = A.acc(), id = account || 'local';
    var players = [{ user:id, name:acc.name, gender:A.gender(), outfit:WARDROBE.outfit(acc), pos:ownPos }];
    if (crew && crew.scene === scene) players.push(...crew.players.filter(function (p) { return p.user !== id; }));
    var roster = members.get(layer), ids = new Set();
    players.forEach(function (p, i) {
      ids.add(p.user);
      var member = roster.get(p.user);
      if (!member) {
        var el = document.createElement('div');
        el.className = 'scene-player' + (i ? '' : ' scene-player-self');
        el.dataset.scenePlayer = p.user;
        layer.appendChild(el);
        member = { el:el }; roster.set(p.user, member);
      }
      var appearance = JSON.stringify([p.name, p.gender, p.outfit]);
      if (member.appearance !== appearance) {
        member.appearance = appearance;
        member.el.innerHTML = '<div class="scene-player-figure">' + HSWARDROBE.figureHTML(p, p.outfit) + '</div><b>' + esc(p.name) + '</b>' +
          (p.user !== 'local' ? '<button type="button" class="scene-player-card" aria-label="查看' + esc(p.name) + '的个人名片"></button>' : '');
      }
      place(member, layer, valid(p.pos) ? p.pos : spawn(p.user), view);
    });
    roster.forEach(function (member, user) {
      if (!ids.has(user)) { member.el.remove(); roster.delete(user); }
    });
    return layer;
  }

  function sendMove() {
    clearTimeout(moveTimer);
    if (!pending || !ownPos || sent !== scene || !social) return;
    var delay = 110 - (performance.now() - lastMove);
    if (delay > 0) { moveTimer = setTimeout(sendMove, delay); return; }
    if (social.moveScene(scene, ownPos)) { lastMove = performance.now(); pending = false; }
  }
  function sync() {
    frame = 0;
    if (!A.ready()) return;
    var id = window.CLOUD && CLOUD.user() || null, stage = activeStage();
    if (id !== account || stage && scene !== stage.dataset.crewScene) {
      if (id !== account) sent = '';
      account = id; if (stage) scene = stage.dataset.crewScene;
      ownPos = null; pending = false; crew = null;
    }
    var now = Date.now();
    if (social && (scene !== sent || now - reportedAt >= 8000) && social.reportScene(scene)) {
      sent = scene; reportedAt = now;
    }
    if (stage) draw(stage);
    if (pending) sendMove();
  }

  function clickScene(e) {
    var stage = e.target.closest('[data-crew-scene]');
    if (!stage || !A.ready() || stage !== activeStage() || stage.classList.contains('editing') ||
        stage.closest('[inert], #dock-world') || document.body.classList.contains('dock-panel-active')) return;
    var card = e.target.closest('.scene-player-card');
    if (card) { if (social) social.openCard(card.closest('[data-scene-player]').dataset.scenePlayer); return; }
    if (e.defaultPrevented || e.button !== 0 || e.detail === 0 || e.target.closest(ui)) return;
    if (scene !== stage.dataset.crewScene || !stage.querySelector('.scene-crew')) return;
    var layer = crewLayer(stage), view = plane(stage, layer);
    if (!view.width || !view.height) return;
    var local = localPoint(layer, e.clientX, e.clientY);
    var x = coordinate(local.x / view.width), floor = view.floor(x);
    if (local.y < floor || local.y > view.height || view.height <= floor) return;
    ownPos = { x:x, y:coordinate((local.y - floor) / (view.height - floor)) };
    pending = true;
    draw(stage);
    sendMove();
  }

  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  roots.concat(document.getElementById('battle')).forEach(function (root) {
    observer.observe(root, { attributes:true, attributeFilter:['hidden'], childList:true, subtree:true });
  });
  document.addEventListener('click', clickScene);
  window.addEventListener('resize', schedule);
  document.addEventListener('visibilitychange', schedule);
  setInterval(schedule, 1000);
  window.HSSCENE = {
    online:function () { sent = ''; pending = !!ownPos; schedule(); },
    offline:function () { sent = ''; crew = null; schedule(); },
    receive:function (message) {
      if (message.scene !== scene || !Array.isArray(message.players)) return;
      crew = message;
      var me = message.players.find(function (p) { return p.user === account; });
      if (!ownPos && me && valid(me.pos)) ownPos = me.pos;
      schedule();
    },
    move:function (message) {
      if (!crew || message.scene !== scene || message.user === account || !valid(message.pos)) return;
      var member = crew.players.find(function (p) { return p.user === message.user; });
      if (member) { member.pos = message.pos; schedule(); }
    }
  };
  var initial = social && social.initialSceneCrew();
  if (initial) HSSCENE.receive(initial);
  schedule();
})();
