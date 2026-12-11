/* 对战双方共用的红蓝入场画面。 */
var HSVERSUS = (function () {
  'use strict';

  function playerSide(profile, blue) {
    var title = profile.title && HSACC.titleName(profile.title), rank = profile.rankInfo;
    var rankText = rank && rankFull(rank.r, rank.dv);
    if (rankText && rank.r === RANKS.length - 1 && rank.stars != null) rankText += ' ' + rank.stars + ' 星';
    var name = profile.name || (blue ? '己方' : '对手'), esc = HSUI.esc;
    return {
      name: name,
      art: '<div class="vs-character" role="img" aria-label="' + esc(name) + '的全身形象">' + HSWARDROBE.figureHTML(profile, profile.outfit) + '</div>',
      badges: (rankText ? '<span class="vs-rank" style="--rank-color:' + (RANK_COLOR[rank.r] || '#9eabc0') + '" aria-label="段位 ' + esc(rankText) + '">' + esc(rankText) + '</span>' : '') +
        (title ? '<span class="vs-title" aria-label="称号 ' + esc(title) + '">' + esc(title) + '</span>' : '')
    };
  }

  function enemySide(enemy) {
    var esc = HSUI.esc;
    return {
      name: enemy.name,
      art: '<div class="vs-character vs-enemy-art">' + (enemy.img ? '<img src="' + esc(enemy.img) + '"' +
        (enemy.facesLeft ? ' class="vs-faces-left"' : '') + ' alt="" draggable="false">' : '<span aria-hidden="true">?</span>') + '</div>',
      badges: (enemy.detail ? '<span class="vs-title">' + esc(enemy.detail) + '</span>' : '') +
        (enemy.types || []).map(HSUI.tchip).join('')
    };
  }

  function create(blue, red, label, bg, pve) {
    var d = document.createElement('dialog'), esc = HSUI.esc, sparks = '';
    d.id = 'vs-splash'; d.className = 'vs-splash';
    d.setAttribute('aria-labelledby', 'vs-heading'); d.setAttribute('aria-modal', 'true');
    for (var i = 0; i < 16; i++) sparks += '<i style="--ray:' + (i * 22.5 + 6) + 'deg;--travel:' + (64 + i % 5 * 24) + 'px"></i>';
    function side(profile, own) {
      var team = own ? '蓝方 · 己方' : '红方 · 对手';
      return '<section class="vs-player ' + (own ? 'vs-blue' : 'vs-red') + '" aria-label="' + team + ' ' + esc(profile.name) + '">' +
        profile.art + '<div class="vs-identity"><span class="vs-team">' + team + '</span><strong class="vs-name">' + esc(profile.name) + '</strong>' +
        (profile.badges ? '<div class="vs-badges">' + profile.badges + '</div>' : '') + '</div></section>';
    }
    d.innerHTML = '<div class="vs-stage"><div class="vs-field vs-field-blue"></div><div class="vs-field vs-field-red"></div>' +
      '<div class="vs-divider" aria-hidden="true"></div><h2 class="vs-label" id="vs-heading">' + esc(label) + '</h2>' +
      '<div class="vs-lineup">' + side(playerSide(blue, true), true) + '<div class="vs-impact" aria-hidden="true"><div class="vs-rays">' + sparks + '</div>' +
      '<b class="vs-word">VS</b></div>' + side(pve ? enemySide(red) : playerSide(red, false), false) + '</div>' +
      '<div class="vs-glow" aria-hidden="true"></div><button type="button" class="vs-skip" autofocus>跳过 <span aria-hidden="true">›</span></button></div>';
    if (bg) d.firstElementChild.style.setProperty('--vs-bg', 'url("' + new URL(bg, document.baseURI).href.replace(/"/g, '%22') + '")');
    return d;
  }

  function show(d, duration, after) {
    var timer, exitTimer, closed = false;
    function close() {
      closed = true;
      clearTimeout(timer); clearTimeout(exitTimer);
      if (d.open && d.close) d.close();
      d.remove();
    }
    function finish() {
      if (closed) return;
      close();
      after();
    }
    d.addEventListener('click', finish);
    d.addEventListener('keydown', function (e) { e.stopPropagation(); }); // 隔离对战快捷键
    d.addEventListener('cancel', function (e) { e.preventDefault(); finish(); });
    document.body.appendChild(d);
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    timer = setTimeout(function () {
      d.classList.add('out');
      exitTimer = setTimeout(finish, 200);
    }, duration);
    return close;
  }

  return { create: create, show: show };
})();
