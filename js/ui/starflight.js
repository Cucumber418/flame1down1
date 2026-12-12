/* 荆楚号 · 指挥中枢飞行训练机 */
(function () {
  'use strict';

  var G = STARFLIGHT, A = HSACC, C = CLOUD, W = G.WIDTH, H = G.HEIGHT, FRAME = 1000 / G.FPS;
  var ids = Object.keys(G.PILOTS), labels = { clear:'训练通关', lost:'机体耐久耗尽', timeout:'首领脱离战区' };
  var keySet = ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','d','w','s','Shift'];
  var fins = {
    bttp:[[-17,9],[-10,-12],[-5,-4],[0,-22],[5,-4],[10,-12],[17,9],[8,13],[0,9],[-8,13]],
    vanber:[[-21,10],[-19,-4],[-9,-11],[-5,-8],[0,-20],[5,-8],[9,-11],[19,-4],[21,10],[9,12],[0,10],[-9,12]],
    threego:[[-24,8],[-13,-7],[-7,-1],[0,-20],[7,-1],[13,-7],[24,8],[12,11],[5,7],[0,14],[-5,7],[-12,11]]
  };
  var fieldArt = G.SECTORS.map(function (sector) {
    return [ACC.form({ sid:sector.sid, lv:1 }), ACC.form({ sid:sector.sid, lv:100 })];
  });
  var stars = Array.from({ length:92 }, function (_, i) {
    return { x:(i * 173 + i * i * 19) % W, y:(i * 91 + i * i * 23) % H, depth:1 + i % 3 };
  });
  var modal, body, source, view, pilot = ids[0], busy = false, boardReq = 0;
  var run, canvas, ctx, sky, sprites = {}, clock, bank, raf, keys = new Set(), drag, goal, paused;

  function esc(value) { return HSUI.esc(String(value)); }
  function fmt(number) { return number.toLocaleString('zh-CN'); }
  function action(name, text, primary) {
    return '<button type="button" class="btn' + (primary ? ' primary' : '') + '" data-sf="' + name + '">' + text + '</button>';
  }
  function setView(name, markup) {
    view = name;
    body.innerHTML = '<div class="sf-screen sf-' + name + '">' + markup + '</div>';
  }
  function message(text) { modal.querySelector('.sf-message').textContent = text || ''; }
  function focusAction(name) { var el = modal.querySelector('[data-sf="' + name + '"]'); if (el) el.focus(); }
  function preload(form) {
    if (sprites[form.img]) return;
    var art = new Image();
    art.src = form.img;
    sprites[form.img] = art;
  }
  function hangar() {
    if (!modal) return;
    var rec = A.acc().starflight;
    setView('hangar', '<div class="sf-intro"><div><h3>选一架飞机出击</h3>' +
      '<p>穿过三个战区，击败精灵首领。击落敌人、擦弹和通关都会加分。</p></div>' +
      '<div class="sf-best"><span>我的最高分</span><strong>' + fmt(rec && rec.best ? rec.best.score : 0) + '</strong></div></div>' +
      '<div class="sf-pilots">' + ids.map(function (id) {
        var p = G.PILOTS[id];
        return '<button type="button" class="sf-pilot" data-sf-pilot="' + id + '" aria-pressed="' + (pilot === id) + '" style="--pilot:' + p.color + '">' +
          '<span class="sf-portrait"><img alt="" src="' + CHARS[id] + '"></span><b>' + p.name + '</b>' +
          '<span class="sf-weapon">' + p.style + '</span><small>' + p.detail + '</small><span class="sf-durability">耐久 ×' + p.hp + '</span></button>';
      }).join('') + '</div>' +
      '<div class="sf-bottom"><p>方向键 / WASD 移动，Shift 慢速微调。触屏拖动移动，飞机自动开火。</p>' +
      '<div class="sf-actions">' + action('rank', '排行榜') + action('start', '开始训练', true) + '</div></div>');
  }
  function open(button) {
    if (modal || !A.ready() || A.inBattle()) return;
    source = button;
    modal = document.createElement('div');
    modal.className = 'soc-dlg sf-overlay';
    modal.id = 'starflight-dlg';
    modal.innerHTML = '<section class="soc-box sf-dialog" role="dialog" aria-modal="true" aria-labelledby="sf-title">' +
      '<header class="sf-head"><h2 id="sf-title">星战训练</h2><button type="button" class="btn" data-sf="close" aria-label="关闭星战训练">×</button></header>' +
      '<div class="sf-body"></div><div class="sf-message" role="status"></div></section>';
    body = modal.querySelector('.sf-body');
    document.body.appendChild(modal);
    modal.addEventListener('click', click);
    fieldArt.forEach(function (forms) { forms.forEach(preload); });
    hangar();
    modal.querySelector('[aria-pressed="true"]').focus();
  }
  function close() {
    stopLoop();
    modal.remove();
    modal = null;
    body = null;
    run = null;
    boardReq++;
    if (source && source.isConnected) source.focus();
  }
  function click(event) {
    var button = event.target.closest('button');
    if (!button || busy) return;
    var chosen = button.dataset.sfPilot, cmd = button.dataset.sf;
    if (chosen) {
      pilot = chosen;
      body.querySelectorAll('[data-sf-pilot]').forEach(function (item) {
        item.setAttribute('aria-pressed', String(item === button));
      });
    } else if (cmd === 'close') {
      if (view === 'game') pause(); else close();
    } else if (cmd === 'start') start();
    else if (cmd === 'pause') pause();
    else if (cmd === 'resume') resume();
    else if (cmd === 'quit' || cmd === 'hangar') {
      stopLoop(); run = null; message(''); hangar(); focusAction('start');
    } else if (cmd === 'rank') readBoard(0);
    else if (cmd === 'page') readBoard(+button.dataset.page);
    else if (cmd === 'retry') settle();
  }
  function start() {
    busy = true;
    message('正在准备训练机…');
    A.starflightTx({ a:'start', pilot:pilot }, function (r) {
      busy = false;
      message('');
      begin(r.ticket);
    }, function (err) {
      busy = false;
      message(err || '训练机没能启动，请重试。');
    });
  }
  function begin(ticket) {
    run = { ticket:ticket, state:G.create(ticket.pilot, ticket.seed), inputs:[] };
    setView('game',
      '<div class="sf-field"><canvas width="' + W + '" height="' + H + '" tabindex="0" aria-label="飞行训练战区，方向键或拖动控制，自动开火"></canvas>' +
      '<div class="sf-pause" hidden><div><h3>训练已暂停</h3><div class="sf-actions">' + action('quit','放弃训练') + action('resume','继续训练',true) + '</div></div></div></div>' +
      '<aside class="sf-hud"><div class="sf-stat sf-sector"><span>战区 <b data-sf-value="sector"></b></span><strong data-sf-value="zone"></strong></div>' +
      '<div class="sf-stat"><span>得分</span><strong data-sf-value="score"></strong></div>' +
      '<div class="sf-stat"><span>机体耐久</span><strong class="sf-hp" data-sf-value="hp"></strong></div>' +
      '<div class="sf-boss" aria-hidden="true"><b data-sf-value="boss"></b><progress aria-label="首领耐久"></progress><small data-sf-value="pattern"></small></div>' +
      '<div class="sf-game-tools">' + action('pause','暂停') + '<small>自动开火<br>拖动 / 方向键</small></div></aside>');
    canvas = body.querySelector('canvas'); ctx = canvas.getContext('2d');
    sky = ctx.createLinearGradient(0, 0, W, H);
    sky.addColorStop(0, '#14283e'); sky.addColorStop(.54, '#081321'); sky.addColorStop(1, '#132d34');
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('lostpointercapture', function () { drag = null; });
    body.querySelector('.sf-hp').style.color = G.PILOTS[ticket.pilot].color;
    run.hud = {};
    body.querySelectorAll('[data-sf-value]').forEach(function (el) { run.hud[el.dataset.sfValue] = el; });
    run.bossMeter = body.querySelector('progress');
    goal = { x:run.state.ship.x, y:run.state.ship.y };
    paint();
    resume();
  }
  function pause() {
    if (paused || view !== 'game') return;
    paused = true;
    stopLoop();
    body.querySelector('.sf-pause').hidden = false;
    focusAction('resume');
  }
  function resume() {
    paused = false;
    body.querySelector('.sf-pause').hidden = true;
    clock = performance.now();
    bank = 0;
    canvas.focus();
    raf = requestAnimationFrame(frame);
  }
  function stopLoop() {
    cancelAnimationFrame(raf);
    keys.clear();
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = null;
    if (run) {
      goal = { x:run.state.ship.x, y:run.state.ship.y };
    }
  }
  function pointerDown(event) {
    if (paused || drag || event.button !== 0) return;
    event.preventDefault();
    canvas.focus();
    canvas.setPointerCapture(event.pointerId);
    drag = { id:event.pointerId, px:event.clientX, py:event.clientY, x:run.state.ship.x, y:run.state.ship.y };
  }
  function pointerMove(event) {
    if (!drag || drag.id !== event.pointerId) return;
    var rect = canvas.getBoundingClientRect();
    goal = { x:drag.x + (event.clientX - drag.px) * W / rect.width,
      y:drag.y + (event.clientY - drag.py) * H / rect.height };
  }
  function keyName(e) { return e.key.length === 1 ? e.key.toLowerCase() : e.key; }
  document.addEventListener('keydown', function (event) {
    if (!modal) return;
    var k = keyName(event);
    if (k === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      if (busy) return;
      if (view === 'game') { if (paused) resume(); else pause(); }
      else close();
    } else if (view === 'game' && !paused && keySet.indexOf(k) >= 0 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault(); event.stopPropagation();
      keys.add(k);
    } else if (k === 'Tab') {
      var items = Array.from(modal.querySelectorAll('button:not(:disabled), canvas')).filter(function (el) { return !!el.getClientRects().length; });
      var edge = event.shiftKey ? items[0] : items[items.length - 1];
      if (document.activeElement === edge || !modal.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? items[items.length - 1] : items[0]).focus();
      }
    }
  }, true);
  window.addEventListener('keyup', function (event) {
    if (!keys.delete(keyName(event)) || !run) return;
    if (keyName(event) !== 'Shift' && !drag) goal = { x:run.state.ship.x, y:run.state.ship.y };
  });
  window.addEventListener('blur', function () { if (modal && view === 'game') pause(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && modal && view === 'game') pause(); });

  function update() {
    var s = run.state, ship = s.ship;
    if (!drag) {
      var dx = Number(keys.has('ArrowRight') || keys.has('d')) - Number(keys.has('ArrowLeft') || keys.has('a'));
      var dy = Number(keys.has('ArrowDown') || keys.has('s')) - Number(keys.has('ArrowUp') || keys.has('w'));
      if (dx || dy) goal = { x:ship.x + dx * W, y:ship.y + dy * H };
    }
    var x = Math.round(Math.min(W, Math.max(0, goal.x)));
    var y = Math.round(Math.min(H, Math.max(0, goal.y)));
    var slow = keys.has('Shift') ? 1 : 0;
    var previous = run.inputs[run.inputs.length - 1];
    if (!previous || previous[1] !== x || previous[2] !== y || previous[3] !== slow) run.inputs.push([s.tick, x, y, slow]);
    G.step(s, x, y, slow);
  }
  function frame(time) {
    if (paused || !run) return;
    bank += Math.min(170, Math.max(0, time - clock));
    clock = time;
    while (bank >= FRAME && run.state.status === 'flying') { update(); bank -= FRAME; }
    paint();
    if (run.state.status === 'flying') raf = requestAnimationFrame(frame);
    else { stopLoop(); settle(); }
  }
  function write(el, value) { if (el.textContent !== value) el.textContent = value; }
  function paint() {
    var s = run.state, p = G.PILOTS[s.pilot], sector = G.SECTORS[s.sector], forms = fieldArt[s.sector];
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    paintStars(s.tick, sector.color);
    s.enemies.forEach(function (e) { paintEnemy(e, forms[e.boss ? 1 : 0], sector.color); });
    s.shots.forEach(function (shot) {
      if (shot.bomb) orb(shot.x, shot.y, 7, '#ffc77e', '#fff5d2');
      else {
        ctx.fillStyle = p.color;
        ctx.fillRect(shot.x - 1.8, shot.y - 8, 3.6, s.pilot === 'bttp' ? 25 : 11);
      }
    });
    s.sparks.forEach(function (effect) {
      ctx.globalAlpha = effect.ttl / 16;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = effect.color;
      ctx.beginPath(); ctx.arc(effect.x, effect.y, effect.r * (18 - effect.ttl) / 17, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.globalAlpha = 1;
    paintShip(s, p);
    s.bullets.forEach(function (b) { orb(b.x, b.y, b.r, b.color, '#fff7e1'); });
    var boss = s.enemies.find(function (e) { return e.boss; }), hud = run.hud;
    write(hud.sector, (s.sector + 1) + ' / ' + G.SECTORS.length);
    write(hud.zone, sector.name);
    write(hud.score, fmt(s.score));
    write(hud.hp, s.ship.hp + ' / ' + p.hp);
    if (run.bossMeter.parentElement.getAttribute('aria-hidden') !== String(!boss)) {
      run.bossMeter.parentElement.setAttribute('aria-hidden', String(!boss));
    }
    if (boss) {
      run.bossMeter.max = boss.max;
      run.bossMeter.value = boss.hp;
      write(hud.boss, forms[1].name);
      var seconds = sector.limit - Math.floor((s.age - boss.born) / G.FPS);
      write(hud.pattern, (boss.hp <= boss.max * .5 ? '强化 · ' : '') + sector.pattern + ' · ' + seconds + ' 秒');
    }
    if (s.age < 72) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 22px sans-serif';
      ctx.fillStyle = '#e2faff'; ctx.fillText(sector.name, W / 2, H * .43);
    }
  }
  function orb(x, y, r, rim, core) {
    ctx.fillStyle = rim;
    ctx.beginPath(); ctx.arc(x, y, r + 1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(x, y, r * .52, 0, Math.PI * 2); ctx.fill();
  }
  function paintStars(tick, color) {
    ctx.strokeStyle = '#85dceb26'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(34, H); ctx.moveTo(W - 34, 0); ctx.lineTo(W - 34, H); ctx.stroke();
    stars.forEach(function (star) {
      var y = (star.y + tick * star.depth * .42) % H;
      ctx.globalAlpha = star.depth * .18;
      ctx.fillStyle = star.depth === 3 ? color : '#cbe9ff';
      ctx.fillRect(star.x, y, star.depth > 1 ? 2 : 1, star.depth + 1);
    });
    ctx.globalAlpha = 1;
  }
  function paintEnemy(e, form, color) {
    var size = e.boss ? 136 : 55, img = sprites[form.img];
    ctx.strokeStyle = e.boss ? color : color + '60';
    ctx.lineWidth = e.boss ? 2 : 1;
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 5, e.r * 1.25, e.r * .86, 0, 0, Math.PI * 2); ctx.stroke();
    if (img && img.complete && img.naturalWidth) {
      var scale = size / Math.max(img.naturalWidth, img.naturalHeight);
      var w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      ctx.drawImage(img, e.x - w / 2, e.y - h / 2, w, h);
    } else orb(e.x, e.y, e.r * .58, color, '#d5eeff');
  }
  function paintShip(s, p) {
    var ship = s.ship;
    ctx.save(); ctx.translate(ship.x, ship.y);
    if (ship.shield) {
      ctx.strokeStyle = s.tick % 6 < 3 ? '#ffffe5' : p.color;
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.fillStyle = p.color + '88';
    ctx.beginPath(); ctx.moveTo(-6, 8); ctx.lineTo(6, 8); ctx.lineTo(0, 30 + s.tick % 6); ctx.fill();
    ctx.fillStyle = '#284a62'; ctx.strokeStyle = p.color; ctx.lineWidth = 2;
    ctx.beginPath();
    fins[s.pilot].forEach(function (pt, i) { if (i) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]); });
    ctx.closePath(); ctx.fill(); ctx.stroke();
    orb(0, 0, 3.5, p.color, '#ffffff');
    ctx.restore();
  }

  function settle() {
    busy = true;
    var s = run.state;
    setView('result', '<h3>' + labels[s.status] + '</h3><p>正在结算 <b>' + fmt(s.score) + '</b> 分…</p>');
    message('');
    A.starflightTx({ a:'finish', id:run.ticket.id, frames:s.tick, inputs:run.inputs }, function (r) {
      busy = false;
      result(r.result);
    }, function (err) {
      busy = false;
      setView('result', '<h3>训练结算</h3><p>' + esc(err || '暂时无法结算，请重试。') + '</p><div class="sf-actions">' +
        action('hangar','返回机库') + action('retry','重试结算',true) + '</div>');
      focusAction('retry');
    });
  }
  function result(r) {
    setView('result', '<h3>' + labels[r.status] + '</h3><div class="sf-score"><strong>' + fmt(r.score) + '</strong><span>分</span></div>' +
      '<div class="sf-counts"><span>击落 <b>' + r.kills + '</b></span><span>首领 <b>' + r.bosses + ' / ' + G.SECTORS.length + '</b></span>' +
      '<span>擦弹 <b>' + r.grazes + '</b></span></div><div class="sf-loot">' +
      (r.energy ? '<span>能量 <b>+' + fmt(r.energy) + '</b></span>' : '') + (r.exp ? '<span>经验 <b>+' + fmt(r.exp) + '</b></span>' : '') + '</div>' +
      '<div class="sf-actions">' + action('rank','排行榜') + action('hangar','返回机库',true) + '</div>');
    run = null;
    A.rewardShown();
    HSREWARD.reveal(body, '.sf-loot > span');
    focusAction('hangar');
  }
  function readBoard(page) {
    var req = ++boardReq;
    message('');
    function draw(html) {
      setView('board', '<div class="sf-rank-heading"><h3>飞行排行榜</h3>' + action('hangar','返回机库') + '</div>' + html);
      focusAction('hangar');
    }
    if (!C.user()) { draw('<p>登录后可参加全服排行。</p>'); return; }
    draw('<p>正在读取成绩…</p>');
    C.api('GET', '/api/starflight/rank?page=' + page).then(function (r) {
      if (!modal || view !== 'board' || req !== boardReq) return;
      if (!r.ok) { draw('<p>' + esc(r.error || '暂时读不到成绩。') + '</p>' + action('rank','重新读取')); return; }
      draw((r.me ? '<p>我的排名 <b>第 ' + r.me.rank + ' 名</b> · ' + fmt(r.me.score) + ' 分</p>' : '') +
        (r.rows.length ? '<table class="sf-rank"><thead><tr><th>排名</th><th>玩家</th><th>飞机</th><th>最高分</th></tr></thead><tbody>' +
        r.rows.map(function (row) {
          var p = G.PILOTS[row.pilot];
          return '<tr' + (row.user === C.user() ? ' class="sf-rank-me"' : '') + '><td>' + row.rank + '</td><th scope="row">' +
            esc(row.name) + '</th><td>' + (p ? p.name : '—') + '</td><td>' + fmt(row.score) + '</td></tr>';
        }).join('') + '</tbody></table>' : '<p>还没有飞行成绩。</p>') +
        (r.pages > 1 ? '<div class="sf-pages">' +
          '<button type="button" class="btn" data-sf="page" data-page="' + (r.page - 1) + '"' + (r.page === 0 ? ' disabled' : '') + '>上一页</button>' +
          '<span>' + (r.page + 1) + ' / ' + r.pages + '</span>' +
          '<button type="button" class="btn" data-sf="page" data-page="' + (r.page + 1) + '"' + (r.page + 1 >= r.pages ? ' disabled' : '') + '>下一页</button></div>' : ''));
    }).catch(function () {
      if (modal && view === 'board' && req === boardReq) draw('<p>网络暂时不可用。</p>' + action('rank','重新读取'));
    });
  }
  document.addEventListener('click', function (event) {
    var entry = event.target.closest('[data-starflight-open]');
    if (entry) open(entry);
  });
})();
