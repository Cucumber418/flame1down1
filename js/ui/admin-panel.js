(function () {
  'use strict';
  var login = document.getElementById('admin-login'), exit = document.getElementById('admin-logout');
  var workspace = document.getElementById('admin-workspace'), status = document.getElementById('admin-status');
  var list = document.getElementById('admin-players'), search = document.getElementById('admin-search');
  var reset = document.getElementById('admin-reset'), controls = reset.querySelector('fieldset');
  var target = document.getElementById('admin-target'), count = document.getElementById('admin-count');
  var tabs = document.getElementById('admin-tools'), mail = document.getElementById('admin-mail');
  var rollback = document.getElementById('admin-rollback'), previewPanel = document.getElementById('admin-rollback-result');
  var previewSummary = document.getElementById('admin-rollback-summary'), previewUsers = document.getElementById('admin-rollback-users');
  var attachmentList = document.getElementById('admin-attachment-list'), kind = document.getElementById('admin-att-kind');
  var item = document.getElementById('admin-att-item'), quantity = document.getElementById('admin-att-count');
  var level = document.getElementById('admin-att-level'), add = document.getElementById('admin-att-add');
  var players = [], selected = '', busy = false;
  var tool = 'reset', catalog = null, attachments = [], mailRequest = null, plan = null, sourceVersion = 0;
  var date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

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
    login.reset(); workspace.hidden = true; tabs.hidden = true; exit.hidden = true; login.hidden = false;
    mail.reset(); rollback.reset(); attachments = []; mailRequest = null; plan = null; sourceVersion++;
    notice(message || '', !!message); login.elements.pass.focus();
  }
  function load() {
    return api('players').then(function (r) {
      if (r.status === 401) { showLogin(); return; }
      if (r.status !== 200) { notice(r.error || '暂时无法读取账号列表', true); return; }
      players = r.players; selected = ''; login.hidden = true; exit.hidden = false; workspace.hidden = false; tabs.hidden = false;
      search.value = ''; reset.reset(); controls.disabled = true;
      target.textContent = '请选择玩家账号'; notice(''); draw(); switchTool('reset');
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
    notice(''); showScope();
    if (tool === 'rollback' && rollback.elements.scope.value === 'one') loadSources();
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

  function option(value, text) {
    var o = document.createElement('option'); o.value = value; o.textContent = text; return o;
  }
  function scopeOf(form) {
    var scope = form.elements.scope.value;
    return { scope: scope, user: scope === 'one' ? selected : '' };
  }
  function showScope() {
    [mail, rollback].forEach(function (form) {
      var scope = scopeOf(form);
      form.querySelector('[data-target]').textContent = scope.scope === 'all' ? '全服玩家' : scope.user ? '@' + scope.user : '请先选择玩家账号';
    });
    mail.querySelector('#admin-mail-send').disabled = mail.elements.scope.value === 'one' && !selected;
  }
  function call(route, payload) {
    return api(route, payload).then(function (response) {
      if (response.status === 401) { showLogin('管理员登录已过期，请重新登录'); return null; }
      if (response.status !== 200) { notice(response.error || '操作未完成，请重试', true); return null; }
      return response;
    }).catch(function () { notice('服务器未返回结果，请稍后重试', true); return null; });
  }
  function action(button, route, payload, done) {
    var fields = Array.from(button.closest('form').querySelectorAll('input, select, textarea')).filter(function (el) { return !el.disabled; });
    busy = true; button.disabled = true; exit.disabled = true; notice('');
    fields.forEach(function (el) { el.disabled = true; });
    call(route, payload).then(function (r) { if (r) done(r); }).finally(function () {
      fields.forEach(function (el) { el.disabled = false; });
      busy = false; button.disabled = false; exit.disabled = false; showScope();
    });
  }
  function switchTool(next) {
    tool = next;
    [reset, mail, rollback].forEach(function (form) { form.hidden = form.id !== 'admin-' + next; });
    tabs.querySelectorAll('[data-tool]').forEach(function (button) { button.setAttribute('aria-pressed', String(button.dataset.tool === next)); });
    notice(''); showScope();
    if (next === 'mail' && !catalog) {
      add.disabled = true;
      call('mail/catalog').then(function (r) { if (r) { catalog = r; add.disabled = false; drawOptions(); } });
    }
    if (next === 'mail') drawAttachments();
    if (next === 'rollback') loadSources();
  }
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tool]');
    if (b && !busy) switchTool(b.dataset.tool);
  });

  function drawOptions() {
    item.replaceChildren();
    var entries = catalog && catalog[kind.value];
    if (entries) Object.keys(entries).sort(function (a, b) { return entries[a].localeCompare(entries[b], 'zh-CN'); }).forEach(function (k) {
      item.appendChild(option(k, entries[k]));
    });
    level.parentNode.hidden = kind.value !== 'mons';
  }
  function drawAttachments() {
    attachmentList.replaceChildren();
    attachments.forEach(function (a, i) {
      var row = document.createElement('li'), button = document.createElement('button');
      row.textContent = catalog[a.kind][a.key] + (a.kind === 'mons' ? ' · LV' + a.level : '') + ' ×' + a.count;
      button.type = 'button'; button.textContent = '移除'; button.dataset.attachment = i;
      row.appendChild(button); attachmentList.appendChild(row);
    });
  }
  kind.addEventListener('change', drawOptions);
  add.addEventListener('click', function () {
    if (busy || !catalog || !item.value) return;
    if (!quantity.reportValidity() || (kind.value === 'mons' && !level.reportValidity())) return;
    var n = Number(quantity.value);
    if (!Number.isSafeInteger(n) || n < 1) { notice('请输入有效的附件数量', true); return; }
    attachments.push({ kind: kind.value, key: item.value, count: n, level: Number(level.value) });
    drawAttachments(); notice('');
  });
  attachmentList.addEventListener('click', function (e) {
    var button = e.target.closest('[data-attachment]');
    if (button && !busy) { attachments.splice(Number(button.dataset.attachment), 1); drawAttachments(); }
  });
  mail.elements.scope.addEventListener('change', showScope);
  mail.addEventListener('submit', function (e) {
    e.preventDefault();
    var range = scopeOf(mail);
    if (busy || (range.scope === 'one' && !range.user)) return;
    var body = Object.assign(range, { title: mail.elements.title.value, body: mail.elements.body.value, attachments: attachments });
    if (!body.body.trim() && !attachments.length) { notice('请填写正文或添加附件', true); return; }
    if (!window.confirm('确认向' + (range.scope === 'all' ? '全服玩家' : ' @' + range.user) + '发送「' + body.title + '」？')) return;
    var fingerprint = JSON.stringify(body);
    if (!mailRequest || mailRequest.fingerprint !== fingerprint) {
      var bytes = crypto.getRandomValues(new Uint8Array(16));
      mailRequest = { fingerprint: fingerprint, id: Array.from(bytes, function (x) { return x.toString(16).padStart(2, '0'); }).join('') };
    }
    body.id = mailRequest.id;
    action(mail.querySelector('[type="submit"]'), 'mail/send', body, function (r) {
      notice('已发送给 ' + r.count + ' 个账号');
      mail.elements.title.value = ''; mail.elements.body.value = '';
      attachments = []; mailRequest = null; drawAttachments();
    });
  });

  function clearPreview() { plan = null; previewPanel.hidden = true; }
  function loadSources() {
    clearPreview();
    var current = ++sourceVersion, scope = scopeOf(rollback), select = rollback.elements.source;
    select.replaceChildren(option('', scope.scope === 'one' && !scope.user ? '请先选择玩家' : '正在读取备份…'));
    rollback.querySelector('[type="submit"]').disabled = true;
    if (scope.scope === 'one' && !scope.user) return;
    call('rollback/sources?' + new URLSearchParams(scope)).then(function (r) {
      if (current !== sourceVersion) return;
      select.replaceChildren(option('', r && r.sources.length ? '请选择备份' : '暂无可用备份'));
      if (r) r.sources.forEach(function (source) {
        var label = source.kind === 'previous' ? '玩家上一版' : source.kind === 'checkpoint' ? '回档前保留点' : '服务器备份';
        select.appendChild(option(source.id, date.format(source.at) + ' · ' + label + (source.kind === 'archive' ? ' · ' + source.id : '')));
      });
    });
  }
  rollback.elements.scope.addEventListener('change', function () { showScope(); loadSources(); });
  rollback.elements.source.addEventListener('change', function () {
    clearPreview(); rollback.querySelector('[type="submit"]').disabled = !rollback.elements.source.value;
  });
  rollback.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy || !rollback.elements.source.value) return;
    var input = Object.assign(scopeOf(rollback), { source: rollback.elements.source.value });
    action(rollback.querySelector('[type="submit"]'), 'rollback/preview', input, function (r) {
      plan = r;
      previewSummary.textContent = '将回档 ' + r.count + ' 个账号' + (r.missing.length ? '。' + r.missing.length + ' 个账号在这份备份中没有可用存档。' : '。');
      previewUsers.replaceChildren();
      r.users.forEach(function (u) {
        var row = document.createElement('li');
        row.textContent = '@' + u.name + (u.savedAt ? ' · ' + date.format(u.savedAt) + ' · 精灵 ' + u.mons + ' 只 · 已完成剧情 ' + u.chapters + ' 段' : ' · 尚无游戏存档');
        previewUsers.appendChild(row);
      });
      r.missing.forEach(function (name) {
        var row = document.createElement('li'); row.textContent = '@' + name + ' · 无可用存档'; previewUsers.appendChild(row);
      });
      previewPanel.hidden = false;
    });
  });
  document.getElementById('admin-rollback-apply').addEventListener('click', function (e) {
    if (busy || !plan || !window.confirm('确认回档 ' + plan.count + ' 个账号？当前进度会先保存为一个回档前保留点。')) return;
    action(e.currentTarget, 'rollback/apply', { token: plan.token }, function (r) {
      notice('已回档 ' + r.count + ' 个账号。回档前的快照已保留。');
      loadSources();
    });
  });
  load().catch(function () { notice('无法连接服务器，请刷新后重试', true); });
})();
