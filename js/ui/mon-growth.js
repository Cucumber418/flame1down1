/* 保存比较所用的精灵属性，确保动画两端都用结算当时的数值和立绘。 */
var HSMONGROWTH = (function () {
  'use strict';
  var esc = HSUI.esc;
  function snapshot(m) {
    return {
      u:m.u, sid:m.sid, lv:m.lv, fs:m.fs, fu:Array.isArray(m.fu) ? m.fu.slice() : undefined, shiny:m.shiny,
      nickname:m.nickname, renameUnlocked:m.renameUnlocked, nat:m.nat,
      iv:m.iv && Object.assign({}, m.iv), ev:m.ev && Object.assign({}, m.ev),
      ins:Array.isArray(m.ins) ? m.ins.slice() : undefined, insX:m.insX
    };
  }
  function portrait(f, state) {
    return f.img ? '<img class="mon-growth-' + state + '" src="' + esc(f.img) + '" alt="" draggable="false">' : '';
  }
  function show(before, after, done) {
    var old = ACC.form(before), next = ACC.form(after), evolved = next.stage > old.stage;
    var motion = evolved && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    var d = document.createElement('div'), previous = document.activeElement;
    d.id = 'mon-growth-dlg'; d.className = 'soc-dlg mon-growth-dialog' + (evolved ? ' evolved' : '') + (motion ? ' pending' : '');
    var name = evolved ? old.speciesName + ' → ' + next.speciesName : next.name;
    var rows = ACC.STAT_KEYS.map(function (key) {
      var a = HSACC.pveStat(before, key), b = HSACC.pveStat(after, key), diff = b - a;
      return '<div class="mon-growth-stat"><dt>' + BASE_NAME[key] + '</dt><dd><span>' + a + '</span><i aria-hidden="true">→</i><strong>' + b +
        '</strong><em class="' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '') + '">' + (diff > 0 ? '+' : '') + diff + '</em></dd></div>';
    }).join('');
    d.innerHTML = '<section class="soc-box mon-growth-box" role="dialog" aria-modal="true" aria-labelledby="mon-growth-title">' +
      '<h2 id="mon-growth-title">' + (evolved ? '精灵进化' : '精灵升级') + '</h2><div class="mon-growth-main">' +
      '<figure class="mon-growth-art" aria-label="' + esc(motion ? old.speciesName : next.speciesName) + '">' +
      (motion ? portrait(old, 'before') + '<span class="mon-growth-light" aria-hidden="true"></span><span class="mon-growth-ring" aria-hidden="true"></span>' : '') +
      portrait(next, 'after') + '</figure><div class="mon-growth-summary"' + (motion ? ' aria-hidden="true"' : '') + '>' +
      '<header><h3>' + esc(name) + '</h3><p>LV ' + before.lv + ' → <b>LV ' + after.lv + '</b></p></header>' +
      '<dl class="mon-growth-stats" aria-label="PVE 能力变化">' + rows + '</dl></div></div>' +
      '<div class="soc-foot"><button type="button" class="btn primary" data-mon-growth-action>' + (motion ? '跳过动画' : '确定') + '</button></div></section>';
    var button = d.querySelector('[data-mon-growth-action]'), summary = d.querySelector('.mon-growth-summary'), art = d.querySelector('.mon-growth-art');
    var loadTimer, animationTimer, started = false, closed = false;
    function reveal() {
      if (!motion || !d.isConnected) return;
      clearTimeout(loadTimer); clearTimeout(animationTimer);
      motion = false;
      d.classList.remove('pending', 'playing');
      summary.removeAttribute('aria-hidden'); art.setAttribute('aria-label', next.speciesName);
      button.textContent = '确定';
    }
    function play() {
      if (!motion || started || !d.isConnected) return;
      clearTimeout(loadTimer);
      started = true; d.classList.add('playing');
      animationTimer = setTimeout(reveal, 1850);
    }
    function close(reset) {
      if (closed) return;
      closed = true;
      clearTimeout(loadTimer); clearTimeout(animationTimer);
      d.remove();
      if (!reset && previous && previous.isConnected) previous.focus({ preventScroll:true });
      done();
    }
    function action() { if (motion) reveal(); else close(); }
    button.addEventListener('click', action);
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); action(); }
      if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); button.focus(); }
    });
    art.addEventListener('animationend', function (e) { if (e.animationName === 'mon-growth-reveal') reveal(); });
    document.body.appendChild(d); button.focus({ preventScroll:true });
    if (motion) {
      loadTimer = setTimeout(play, 900);
      Promise.all(Array.from(art.querySelectorAll('img'), function (im) {
        return im.decode ? im.decode().catch(function () {}) : Promise.resolve();
      })).then(function () { requestAnimationFrame(play); });
    }
    return { close:close, el:d };
  }
  return { snapshot:snapshot, show:show };
})();
