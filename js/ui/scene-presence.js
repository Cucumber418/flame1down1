/* 场景成员和移动目的地由社交连接同步。面板或战斗开启时，玩家仍留在原场景。 */
(function () {
  'use strict';
  var A = window.HSACC, social = window.HSSOCIAL, esc = HSUI.esc;
  var roots = ['pg-social','dock-world','pg-explore','pg-arena'].map(function (id) { return document.getElementById(id); });
  var members = new WeakMap(), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  var scene = 'ship:鄂州', sent = '', reportedAt = 0, crew = null, frame = 0;
  var account = null, ownPos = null, pending = false, lastMove = -Infinity, moveTimer;
  var actions = null, actionFrame = 0;
  var approach = null, approachTimer, replayActor = null;
  var interactiveActors = '.ship-guest, .npc-stand, .wf-mon, .xmas-scene-npc, [data-highland-friend], .hm-poke';
  var solidActors = interactiveActors + ', .xmas-scene-friends .xmas-friends > span, .spa-float';
  var choices = [
    ['openCard', '查看名片', 'M3 5h18v14H3zM13 10h5m-5 4h5M5.5 16v-1a3 3 0 0 1 5 0v1M8 9a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'],
    ['openDM', '私信', 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 6h10m-10 3h6'],
    ['askFight', '切磋', 'm14.5 11.5 5.5-5.5V3h-3l-5.5 5.5m-3 3L6 14m-2-1 7 7m-4.5-2.5L3 21m12.5-9.5L18 14m2-1-7 7m4.5-2.5L21 21M3 3v3l10.5 10.5 3-3L6 3H3z']
  ];
  var ui = 'button, a, input, select, textarea, label, [role="button"], [role="dialog"], [contenteditable], .planet-map-heading, .ship-scene-heading, .scene-player';
  var sceneImage = '[data-crew-scene] img, .mayar-map img, .earth-atlas img, .planet-atlas img';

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

  function artworkView(stage, layer) {
    var image = stage.querySelector('.wf-bg, .earth-place-art, .ship-scene-art img, .area-scene > img, .home-bg');
    var map = image && image.naturalWidth ? image : layer.parentElement;
    var r = map.getBoundingClientRect();
    var a = localPoint(layer, r.left, r.top), b = localPoint(layer, r.right, r.bottom);
    var view = { left:Math.min(a.x,b.x), top:Math.min(a.y,b.y), w:Math.abs(b.x-a.x), h:Math.abs(b.y-a.y) };
    if (map === image) {
      var css = getComputedStyle(image), position = css.objectPosition.split(' ');
      view.iw = image.naturalWidth; view.ih = image.naturalHeight;
      view.fit = css.objectFit; view.flip = image.classList.contains('flip');
      view.px = Number.isFinite(parseFloat(position[0])) ? parseFloat(position[0]) / 100 : .5;
      view.py = Number.isFinite(parseFloat(position[1])) ? parseFloat(position[1]) / 100 : .5;
    }
    return view;
  }

  function plane(stage, layer) {
    var width = layer.clientWidth, height = layer.clientHeight, art = artworkView(stage, layer);
    var key = stage.dataset.crewScene, room = stage.querySelector('[data-terrain-room]');
    if (key.indexOf('home:') === 0 && room) key = 'home:' + room.dataset.terrainRoom;
    if ((key === 'ship:鄂州' || key === 'ship:孝感') && art.iw < art.ih) key += ':portrait';
    function band(x) {
      var ix = (x * width - art.left) / art.w * 100;
      return SCENE_MOTION.walkBand(key, stage.dataset.crewBg, ix, art).map(function (y) {
        return clamp(art.top + y * art.h / 100, 0, height);
      });
    }
    // 很窄的取景可能把整段地面裁出画面，近景保留一条步道。
    var hasGround = art.w && art.h && [0, .125, .25, .375, .5, .625, .75, .875, 1].some(function (x) {
      var limits = band(x); return limits[1] - limits[0] >= 8;
    });
    return { width:width, height:height, band:hasGround ? band : function () { return [height * .86,height]; } };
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
    var x = walkableX(view, point.x);
    var band = view.band(x);
    return { x:x * view.width, y:band[0] + point.y * (band[1] - band[0]) };
  }

  function place(member, layer, point, view, plannedRoute) {
    var moved = member.pos && (member.pos.x !== point.x || member.pos.y !== point.y);
    var dest = pixels(point, view), el = member.el;
    var left = Math.round(dest.x * 100) / 100, top = Math.round(dest.y * 100) / 100;
    member.pos = point;
    if (plannedRoute === undefined && parseFloat(el.style.left) === left && parseFloat(el.style.top) === top) return;
    var previous = (moved || plannedRoute) && !reducedMotion.matches ? feet(el, layer) : null;
    if (member.anim) { member.anim.cancel(); member.anim = null; }
    el.classList.remove('walking');
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.zIndex = Math.round(dest.y);
    if (!previous || !el.animate || plannedRoute === null || distance(previous, dest) < 2) return;
    var route = plannedRoute || SCENE_MOTION.walkPath(previous, dest, view), length = 0;
    route.forEach(function (p, i) {
      if (i) length += distance(route[i - 1], p);
      p.travelled = length;
    });
    if (length < 2) return;
    var anim = el.animate(route.map(function (p) {
      return { transform:'translate(' + (p.x - dest.x) + 'px,' + (p.y - dest.y) + 'px)', offset:p.travelled / length };
    }), { duration:clamp(length * 3.6, 170, 1350) / .6, easing:'linear' });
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
    drawShipAka(stage, layer, view);
    var acc = A.acc(), id = account || 'local';
    var players = [{ user:id, name:acc.name, gender:A.gender(), outfit:WARDROBE.outfit(acc), pos:ownPos }];
    if (crew && crew.scene === scene) players.push(...crew.players.filter(function (p) { return p.user !== id && !(p.visitor && window.HSCREW?.hidden('players')); }));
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
      var appearance = JSON.stringify([p.name, p.gender, p.outfit, p.visitor, p.managed]);
      if (member.appearance !== appearance) {
        member.appearance = appearance;
        var action = i && (!p.visitor || p.managed) ? '<button type="button" class="scene-player-actions" aria-label="与' + esc(p.name) + '互动" aria-expanded="false"></button>'
          : p.user !== 'local' ? '<button type="button" class="scene-player-card" aria-label="查看' + (i ? esc(p.name) + '的' : '自己的') + '个人名片"></button>' : '';
        member.el.innerHTML = '<div class="scene-player-figure">' + HSWARDROBE.figureHTML(p, p.outfit) + '</div><b>' + esc(p.name) + '</b>' +
          action;
      }
      place(member, layer, valid(p.pos) ? p.pos : spawn(p.user), view);
    });
    roster.forEach(function (member, user) {
      if (!ids.has(user)) { member.el.remove(); roster.delete(user); }
    });
    return layer;
  }
  function drawShipAka(stage, layer, view) {
    var spot = A.nearbyShipAka(stage.dataset.crewScene), actor = layer.querySelector('[data-ship-aka]');
    if (!spot) { if (actor) actor.remove(); return; }
    if (!actor || Number(actor.dataset.shipAka) !== spot.time) {
      if (actor) actor.remove();
      actor = document.createElement('button');
      actor.type = 'button'; actor.className = 'wf-mon ship-aka';
      actor.dataset.shipAka = spot.time;
      actor.setAttribute('aria-label', '捕捉野生阿卡，LV' + spot.lv);
      actor.innerHTML = '<span class="wf-sh"></span><img src="' + SPRITES.aka + '" alt=""><span class="ship-aka-name">阿卡 · LV' + spot.lv + '</span>';
      actor.addEventListener('click', function () { A.startShipAka(stage, spot.time); });
      layer.appendChild(actor);
    }
    function placeAt(x) {
      var at = pixels({ x:x, y:.76 }, view);
      actor.style.left = Math.round(at.x) + 'px';
      actor.style.top = Math.round(at.y) + 'px';
      actor.style.zIndex = Math.round(at.y);
    }
    var size = view.width + ':' + view.height;
    if (actor.akaLayout === size) return;
    if (activeStage() !== stage || document.querySelector('.soc-dlg:not([hidden], [hidden] *)')) {
      placeAt(spot.x); return;
    }
    var open = [spot.x, .24, .76, .5, .14, .86].some(function (x) {
      placeAt(x);
      var rect = actor.getBoundingClientRect();
      var top = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return !!top && actor.contains(top);
    });
    if (open) actor.akaLayout = size;
    else placeAt(spot.x);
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
      closeActions(); cancelApproach();
      if (id !== account) sent = '';
      account = id; if (stage) scene = stage.dataset.crewScene;
      ownPos = null; pending = false; crew = null;
    }
    var now = Date.now();
    if (social && (scene !== sent || now - reportedAt >= 8000) && social.reportScene(scene)) {
      sent = scene; reportedAt = now;
    }
    var layer = stage && draw(stage);
    if (actions) {
      var member = layer && members.get(layer).get(actions.user);
      var trigger = member && member.el.querySelector('.scene-player-actions');
      if (!trigger || !sceneInteractive(stage)) closeActions();
      else {
        if (actions.trigger !== trigger) anchorActions(trigger, member.el);
        if (!actionFrame) positionActions();
      }
    }
    if (pending) sendMove();
  }

  function sceneInteractive(stage) {
    return stage && A.ready() && stage === activeStage() && !stage.classList.contains('editing') &&
      !stage.closest('[inert], #dock-world') && !document.body.classList.contains('dock-panel-active');
  }

  function closeActions(restoreFocus) {
    if (!actions) return;
    var current = actions; actions = null;
    cancelAnimationFrame(actionFrame); actionFrame = 0;
    current.trigger.setAttribute('aria-expanded', 'false');
    current.trigger.removeAttribute('aria-controls');
    current.layer.remove();
    if (restoreFocus) current.trigger.focus({ preventScroll:true });
  }

  function positionActions() {
    actionFrame = 0;
    var current = actions;
    if (!current.trigger.isConnected) { schedule(); return; }
    var r = current.player.getBoundingClientRect(), layer = current.layer, wheel = current.wheel;
    var stage = current.player.closest('[data-crew-scene]').getBoundingClientRect();
    var a = localPoint(layer, stage.left, stage.top), b = localPoint(layer, stage.right, stage.bottom);
    var left = Math.max(0, Math.min(a.x, b.x)), right = Math.min(layer.clientWidth, Math.max(a.x, b.x));
    var top = Math.max(0, Math.min(a.y, b.y)), bottom = Math.min(layer.clientHeight, Math.max(a.y, b.y));
    var anchor = rotated() ? localPoint(layer, r.right, (r.top + r.bottom) / 2) : localPoint(layer, (r.left + r.right) / 2, r.top);
    var x = clamp(anchor.x - wheel.offsetWidth / 2, left + 6, right - wheel.offsetWidth - 6);
    var y = clamp(anchor.y - wheel.offsetHeight - 21, top + 6, bottom - wheel.offsetHeight - 6);
    wheel.style.left = x + 'px'; wheel.style.top = y + 'px';
    if (current.player.classList.contains('walking')) actionFrame = requestAnimationFrame(positionActions);
  }

  function anchorActions(trigger, player) {
    actions.trigger = trigger; actions.player = player;
    actions.wheel.setAttribute('aria-label', player.querySelector('b').textContent + '的互动选项');
    trigger.setAttribute('aria-expanded', 'true'); trigger.setAttribute('aria-controls', actions.wheel.id);
  }

  function openActions(trigger) {
    var player = trigger.closest('[data-scene-player]');
    var layer = document.createElement('div'), wheel = document.createElement('div');
    layer.className = 'scene-actions-layer'; wheel.id = 'scene-action-wheel'; wheel.className = 'scene-action-wheel';
    wheel.setAttribute('role', 'group');
    wheel.innerHTML = choices.map(function (choice) {
      return '<button type="button" data-crew-action="' + choice[0] + '"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + choice[2] + '"/></svg><span>' + choice[1] + '</span></button>';
    }).join('');
    layer.appendChild(wheel); document.body.appendChild(layer);
    actions = { user:player.dataset.scenePlayer, layer:layer, wheel:wheel };
    anchorActions(trigger, player);
    positionActions();
    wheel.querySelector('button').focus({ preventScroll:true });
  }

  function showRipple(layer, point) {
    var ripple = document.createElement('i');
    ripple.className = 'scene-step-ripple'; ripple.setAttribute('aria-hidden', 'true');
    ripple.style.left = point.x + 'px'; ripple.style.top = point.y + 'px';
    layer.appendChild(ripple);
    setTimeout(function () { ripple.remove(); }, 680);
  }

  function distance(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }

  function walkableX(view, x) {
    var band = view.band(x);
    if (band[1] - band[0] > 3) return x;
    var gap = 12 / view.width;
    for (var d = gap; d < 1 + gap; d += gap) {
      var options = [Math.max(0, x - d), Math.min(1, x + d)];
      var validX = options.find(function (candidate) {
        var limits = view.band(candidate);
        return limits[1] - limits[0] > 3;
      });
      if (validX !== undefined) return validX;
    }
    return x;
  }

  function positionOnFloor(point, view, nearest) {
    if (!view.width || !view.height) return null;
    if (!nearest && (point.x < 0 || point.x > view.width || point.y > view.height)) return null;
    var x = coordinate(point.x / view.width);
    if (nearest) x = coordinate(walkableX(view, x));
    var band = view.band(x);
    if (band[1] - band[0] <= 3 || !nearest && (point.y < band[0] || point.y > band[1])) return null;
    return { x:x, y:coordinate((point.y - band[0]) / (band[1] - band[0])) };
  }

  function moveTo(member, layer, view, position, route) {
    ownPos = position;
    pending = true;
    place(member, layer, position, view, route);
    sendMove();
  }

  function collisionBody(actor, layer) {
    var art = actor.querySelector('.scene-npc-figure') || actor;
    var point = feet(art, layer);
    point.y += parseFloat(actor.style.getPropertyValue('--scene-shadow-drop')) || 0;
    return { actor:actor, x:point.x, y:point.y,
      rx:Math.max(5, art.offsetWidth * .21),
      ry:Math.max(3, art.offsetHeight * .06) };
  }

  function bodiesIn(stage, layer) {
    return Array.from(stage.querySelectorAll(solidActors)).filter(function (actor) {
      return !actor.classList.contains('wf-out') && actor.getClientRects().length;
    }).map(function (actor) { return collisionBody(actor, layer); });
  }

  function clearOfBodies(point, bodies) {
    return !bodies.some(function (body) { return SCENE_MOTION.insideBody(point, body); });
  }

  function standingSpot(wanted, here, view, bodies) {
    if (clearOfBodies(wanted, bodies)) return wanted;
    var best = null, cost = Infinity;
    bodies.forEach(function (body) {
      if (!SCENE_MOTION.insideBody(wanted, body)) return;
      var dx = (here.x - body.x) / body.rx, dy = (here.y - body.y) / body.ry;
      var length = Math.hypot(dx, dy) || 1;
      var towardPlayer = { x:body.x + dx / length * (body.rx + 3), y:body.y + dy / length * (body.ry + 3) };
      [towardPlayer].concat(SCENE_MOTION.bodyRim(body, 1.2)).forEach(function (p) {
        var position = positionOnFloor(p, view, true);
        if (!position) return;
        p = pixels(position, view);
        var score = distance(p, here) + distance(p, wanted) * .1;
        if (score < cost && clearOfBodies(p, bodies)) { best = p; cost = score; }
      });
    });
    return best;
  }

  function walkTo(member, layer, view, here, goal, bodies) {
    var route = SCENE_MOTION.walkAround(here, goal, view, bodies);
    var end = positionOnFloor(route[route.length - 1], view, true);
    if (end) moveTo(member, layer, view, end, route);
  }

  function localWalker(stage) {
    var layer = crewLayer(stage);
    var member = members.get(layer).get(account || 'local');
    return member && { layer:layer, member:member, height:member.el.offsetHeight };
  }

  function cancelApproach() {
    clearTimeout(approachTimer);
    approach = null;
  }

  function approachTick() {
    if (!approach) return;
    var intent = approach, stage = activeStage(), actor = intent.actor;
    if (!sceneInteractive(stage) || stage.dataset.crewScene !== intent.scene || !actor.isConnected ||
        !stage.contains(actor) || actor.matches(':disabled, .wf-out') ||
        document.querySelector('.soc-dlg:not([hidden], [hidden] *)')) { cancelApproach(); return; }
    var walker = localWalker(stage);
    if (!walker || walker.layer !== intent.layer) { cancelApproach(); return; }
    if (walker.member.anim) { approachTimer = setTimeout(approachTick, 65); return; }
    var layer = walker.layer, view = plane(stage, layer), here = feet(walker.member.el, layer);
    var body = collisionBody(actor, layer), contact = positionOnFloor(body, view, true);
    if (!contact) { cancelApproach(); return; }
    var target = pixels(contact, view), goal = pixels(intent.goal, view);
    var slack = clamp(walker.height * .28, 19, 35);
    var reach = { x:target.x, y:target.y, rx:body.rx + slack, ry:body.ry + slack };
    if (distance(here, goal) > slack && performance.now() < intent.until) { approachTimer = setTimeout(approachTick, 65); return; }
    cancelApproach();
    if (distance(here, goal) > slack || !SCENE_MOTION.insideBody(goal, reach) || !SCENE_MOTION.insideBody(here, reach)) return;
    replayActor = actor;
    try { actor.click(); } finally { replayActor = null; }
  }

  function clickActor(e) {
    if (e.target === replayActor || e.button !== 0) return;
    var actor = e.target.closest(interactiveActors), stage = actor && actor.closest('[data-crew-scene]');
    cancelApproach();
    if (!actor || !sceneInteractive(stage) || actor.matches(':disabled, .wf-out')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    closeActions();
    var walker = localWalker(stage);
    if (!walker) return;
    var layer = walker.layer, view = plane(stage, layer), here = feet(walker.member.el, layer);
    var body = collisionBody(actor, layer), contact = positionOnFloor(body, view, true);
    if (!contact) return;
    var bodies = bodiesIn(stage, layer), goal = standingSpot(pixels(contact, view), here, view, bodies);
    if (!goal) return;
    approach = { actor:actor, scene:stage.dataset.crewScene, layer:layer, goal:positionOnFloor(goal, view, true), until:performance.now() + 2600 };
    showRipple(layer, goal);
    walkTo(walker.member, layer, view, here, goal, bodies);
    approachTick();
  }

  function clickScene(e) {
    var action = e.target.closest('[data-crew-action]');
    var trigger = e.target.closest('.scene-player-actions');
    if (actions) {
      if (actions.wheel.contains(e.target)) {
        if (action) {
          var user = actions.user;
          closeActions(true);
          social[action.dataset.crewAction](user);
        }
        return;
      }
      var toggled = actions.trigger === trigger;
      closeActions();
      if (toggled) return;
    }
    var stage = e.target.closest('[data-crew-scene]');
    if (!sceneInteractive(stage)) return;
    if (trigger) { if (social) openActions(trigger); return; }
    var card = e.target.closest('.scene-player-card');
    if (card) { if (social) social.openCard(card.closest('[data-scene-player]').dataset.scenePlayer); return; }
    if (e.defaultPrevented || e.button !== 0 || e.detail === 0 || e.target.closest(ui)) return;
    if (scene !== stage.dataset.crewScene || !stage.querySelector('.scene-crew')) return;
    var walker = localWalker(stage);
    if (!walker) return;
    var layer = walker.layer, view = plane(stage, layer);
    if (!view.width || !view.height) return;
    var local = localPoint(layer, e.clientX, e.clientY);
    var position = positionOnFloor(local, view, true);
    if (!position) return;
    var here = feet(walker.member.el, layer), bodies = bodiesIn(stage, layer);
    var goal = standingSpot(pixels(position, view), here, view, bodies);
    if (goal) { showRipple(layer, goal); walkTo(walker.member, layer, view, here, goal, bodies); }
  }

  function schedule() { if (!frame) frame = requestAnimationFrame(sync); }
  var observer = new MutationObserver(schedule);
  roots.concat(document.getElementById('battle')).forEach(function (root) {
    observer.observe(root, { attributes:true, attributeFilter:['hidden'], childList:true, subtree:true });
  });
  document.addEventListener('click', clickActor, true);
  document.addEventListener('click', clickScene);
  document.addEventListener('dragstart', function (e) {
    if (e.target.matches(sceneImage)) e.preventDefault();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (approach) { cancelApproach(); e.preventDefault(); }
    if (actions) { closeActions(true); e.preventDefault(); }
  });
  document.addEventListener('focusin', function (e) {
    if (actions && e.target !== actions.trigger && !actions.wheel.contains(e.target)) closeActions();
  });
  window.addEventListener('scroll', function () { if (actions && !actionFrame) positionActions(); }, { passive:true, capture:true });
  window.addEventListener('resize', schedule);
  window.addEventListener('crew-settings-change', function (e) { if (e.detail === 'players') schedule(); });
  document.addEventListener('visibilitychange', schedule);
  setInterval(schedule, 1000);
  window.HSSCENE = {
    online:function () { sent = ''; pending = !!ownPos; schedule(); },
    offline:function () { sent = ''; crew = null; closeActions(); cancelApproach(); schedule(); },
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
