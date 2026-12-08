/* 新伙伴统一展示：只观察当前会话新增个体，排队等待剧情、战斗和奖励面板结束。 */
(function () {
  'use strict';
  var known = Object.create(null), queue = [], owner = null, frame = 0, active = null;
  var H = window.HSUI, esc = H.esc;
  function identity(a) { return a ? a.name + ':' + (a.created || '') : null; }
  function seed(a) {
    known = Object.create(null); queue = []; owner = identity(a);
    if (active) active.close(true);
    (a && a.mons || []).forEach(function (m) { known[m.u] = true; });
  }
  function observe(a) {
    if (!a) { if (owner) seed(null); return; }
    if (owner && owner !== identity(a)) { seed(a); return; }
    owner = identity(a);
    (a.mons || []).forEach(function (m) {
      if (known[m.u]) return;
      known[m.u] = true;
      if (SPMAP[m.sid]) queue.push({ u: m.u, m: JSON.parse(JSON.stringify(m)) });
    });
    schedule();
  }
  function blocked() {
    var A = window.HSACC, battle = document.getElementById('battle'), vn = document.getElementById('vn');
    var dialog = Array.from(document.querySelectorAll('.soc-dlg')).some(function (d) { return !d.querySelector('.bp-nursery'); });
    return !A || !A.ready() || (A.inBattle && A.inBattle()) || (battle && battle.offsetParent && !battle.hidden) || (vn && vn.offsetParent && !vn.hidden) || document.body.classList.contains('story-fight') || dialog || !!document.querySelector('.cgv-dlg, #mailbox, #news, #story-news');
  }
  function schedule() { if (queue.length && !active && !frame) frame = requestAnimationFrame(flush); }
  function flush() {
    frame = 0;
    if (active || !queue.length || blocked()) return;
    var next = queue.shift(), A = HSACC, m = A.mon(next.u) || next.m;
    if (!m || !SPMAP[m.sid]) { schedule(); return; }
    show(m);
  }
  function show(m) {
    var a = HSACC.acc(), f = ACC.form(m), s = SPMAP[m.sid], tab = 'base', prev = document.activeElement;
    var d = document.createElement('div'); d.className = 'soc-dlg mon-get-dialog'; d.id = 'mon-get-dlg';
    var tabs = [['base', '信息'], ['stats', '能力'], ['moves', '技能'], ['life', '生活技能'], ['ins', '刻印']];
    function close(reset) {
      if (!d.isConnected) return;
      d.remove(); active = null;
      if (!reset && prev && prev.isConnected && prev.focus) prev.focus({ preventScroll: true });
      schedule();
    }
    active = { close: close };
    function render() {
      var profile = document.createElement('div'); profile.innerHTML = HSACC.publicMonProfile(m, tab);
      var detail = profile.querySelector('.bag-detail-body');
      if (tab === 'base') {
        var art = detail.querySelector('.d-art'); if (art) art.remove();
        var h = detail.querySelector('.d-head'); if (h) h.classList.add('mon-get-basic');
        var note = document.createElement('p'); note.className = 'mon-get-nature';
        note.textContent = '性格 · ' + m.nat + '（' + GROW.natText(m.nat) + '）'; detail.prepend(note);
        note.insertAdjacentHTML('afterend', HSACC.talentsHTML(m, true));
        var ability = document.createElement('p'); ability.className = 'bag-mon-lore';
        ability.innerHTML = '<b>特性 · ' + esc(s.ability && s.ability.n || '暂无') + '</b><br>' + esc(s.ability && s.ability.d || ''); detail.appendChild(ability);
        detail.insertAdjacentHTML('beforeend', '<h4>生活技能</h4>' + HSACC.lifeHTML(m));
      }
      var inTeam = (a.teams || []).some(function (t) { return t.indexOf(m.u) >= 0; });
      d.innerHTML = '<section class="soc-box mon-get-box' + (m.shiny ? ' shiny' : '') + '" role="dialog" aria-modal="true" aria-labelledby="mon-get-title"><header class="mon-get-header"><div><small>新的旅伴 · 精灵资料</small><h2 id="mon-get-title">获得' + (m.shiny ? '异色' : '') + esc(f.name) + '！</h2></div><span class="mon-get-count">' + (queue.length ? '另有 ' + queue.length + ' 只待查看' : '欢迎加入旅程') + '</span></header><div class="mon-get-main"><figure class="mon-get-art"><i class="mon-get-glow"></i><img src="' + esc(f.img) + '" alt="' + esc(f.name) + '"></figure><div class="mon-get-profile store-profile-dialog"><section class="bag-detail"><nav class="bag-detail-tabs" role="tablist" aria-label="新精灵资料">' + tabs.map(function (t) { return '<button type="button" role="tab" data-mon-get-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</nav>' + detail.outerHTML + '</section></div></div><footer class="mon-get-footer"><p>' + (inTeam ? '已加入配队，随时可以一起出发。' : '已收入精灵仓库，可在精灵一览中编入配队。') + '</p><button type="button" class="btn primary" data-mon-get-close>' + (queue.length ? '下一只' : '好的') + '</button></footer></section>';
    }
    d.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mon-get-tab]');
      if (b) { tab = b.dataset.monGetTab; render(); d.querySelector('[data-mon-get-tab="' + tab + '"]').focus(); return; }
      if (e.target.closest('[data-mon-get-close]')) close();
    });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.target.matches('[data-mon-get-tab]') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].indexOf(e.key) >= 0) {
        e.preventDefault(); var i = tabs.findIndex(function (x) { return x[0] === tab; });
        tab = tabs[e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length][0]; render(); d.querySelector('[data-mon-get-tab="' + tab + '"]').focus(); return;
      }
      if (e.key === 'Tab') { var bs = Array.from(d.querySelectorAll('button:not(:disabled)')), first = bs[0], last = bs[bs.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    });
    render(); document.body.appendChild(d); d.querySelector('[data-mon-get-close]').focus({ preventScroll: true });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
  window.HSACQUIRE = { seed: seed, observe: observe };
})();
