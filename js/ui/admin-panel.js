(function () {
  'use strict';
  var login = document.getElementById('admin-login'), exit = document.getElementById('admin-logout');
  var workspace = document.getElementById('admin-workspace'), status = document.getElementById('admin-status');
  var list = document.getElementById('admin-players'), search = document.getElementById('admin-search');
  var reset = document.getElementById('admin-reset'), controls = reset.querySelector('fieldset');
  var target = document.getElementById('admin-target'), count = document.getElementById('admin-count');
  var players = [], selected = '', busy = false;

  function notice(message, bad) {
    status.textContent = message;
    status.classList.toggle('error', !!bad);
  }
  function api(route, data) {
    var options = { cache: 'no-store' };
    if (data) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(data);
    }
    return fetch('/api/admin/' + route, options).then(function (r) {
      return r.json().then(function (result) { result.status = r.status; return result; });
    });
  }
  function draw() {
    var query = search.value.trim().toLowerCase();
    var visible = players.filter(function (name) { return name.toLowerCase().indexOf(query) >= 0; });
    count.textContent = visible.length + ' / ' + players.length;
    list.replaceChildren();
    visible.forEach(function (name) {
      var row = document.createElement('li'), button = document.createElement('button');
      button.type = 'button';
      button.dataset.user = name;
      button.textContent = '@' + name;
      button.setAttribute('aria-pressed', String(name === selected));
      row.appendChild(button);
      list.appendChild(row);
    });
    if (!visible.length) {
      var empty = document.createElement('li'); empty.textContent = '没有匹配的玩家账号'; list.appendChild(empty);
    }
  }
  function showLogin(message) {
    players = []; selected = '';
    login.reset(); workspace.hidden = true; exit.hidden = true; login.hidden = false;
    notice(message || '', !!message); login.elements.pass.focus();
  }
  function load() {
    return api('players').then(function (r) {
      if (r.status === 401) { showLogin(); return; }
      if (r.status !== 200) { notice(r.error || '暂时无法读取账号列表', true); return; }
      players = r.players; selected = ''; login.hidden = true; exit.hidden = false; workspace.hidden = false;
      search.value = ''; reset.reset(); controls.disabled = true;
      target.textContent = '请选择玩家账号'; notice(''); draw();
    });
  }
  login.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    busy = true; login.querySelector('button').disabled = true;
    api('login', { user: login.elements.user.value, pass: login.elements.pass.value }).then(function (r) {
      if (!r.ok) { notice(r.error || '登录失败', true); return; }
      login.reset(); return load();
    }).catch(function () { notice('无法连接服务器，请稍后重试', true); }).finally(function () {
      busy = false; login.querySelector('button').disabled = false;
    });
  });
  search.addEventListener('input', draw);
  list.addEventListener('click', function (e) {
    var button = e.target.closest('[data-user]');
    if (!button || busy) return;
    selected = button.dataset.user; reset.reset(); controls.disabled = false;
    target.textContent = '@' + selected;
    list.querySelectorAll('[data-user]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === button)); });
    notice('');
  });
  reset.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!selected || busy) return;
    var pass = reset.elements.pass.value;
    if (pass !== reset.elements.confirm.value) { notice('两次输入的新密码不一致', true); return; }
    if (!window.confirm('重置 @' + selected + ' 的密码？该玩家在所有设备上的登录会失效。')) return;
    busy = true; controls.disabled = true; exit.disabled = true;
    api('reset', { user: selected, pass: pass }).then(function (r) {
      if (r.status === 401) { showLogin('管理员登录已过期，请重新登录'); return; }
      if (!r.ok) { notice(r.error || '重置失败', true); return; }
      reset.reset(); notice('已重置 @' + r.user + ' 的密码');
    }).catch(function () { notice('服务器未返回结果，请稍后核对', true); }).finally(function () {
      busy = false; controls.disabled = !selected; exit.disabled = false;
    });
  });
  exit.addEventListener('click', function () {
    if (busy) return;
    busy = true; exit.disabled = true;
    api('logout', {}).then(function (r) {
      if (r.ok || r.status === 401) showLogin();
      else notice(r.error || '退出失败，请重试', true);
    }).catch(function () { notice('退出失败，请重试', true); }).finally(function () { busy = false; exit.disabled = false; });
  });
  load().catch(function () { notice('无法连接服务器，请刷新后重试', true); });
})();
