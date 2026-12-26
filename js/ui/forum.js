/* 论坛使用独立页面，返回后仍停在原来的地图或导航面板。 */
(function () {
  'use strict';

  var A = window.HSACC, C = window.CLOUD, esc = HSUI.esc;
  var trigger = document.getElementById('forum-btn'), dialog = document.getElementById('forum-page');
  var header = dialog.querySelector('[data-forum-bar]'), view = dialog.querySelector('[data-forum-view]');
  var user = C.user(), seenKey = 'hs-board-seen', latest = 0;
  var list = { category:'', query:'', rows:[], next:null, offset:0 };
  var mode = 'list', request = 0, thread = null, me = null, openedFrom = null;
  var categories = {}, emotes = {}, limits = { titleLimit:60, textLimit:2000, replyLimit:1000 };
  var draft = { topic:'', text:'', category:'general' }, drafts = new Map();

  function api(method, path, body) { return C.api(method, path, body); }
  function announce(text) { dialog.querySelector('[role="status"]').textContent = text || ''; }
  function seen() {
    try { return +localStorage.getItem(seenKey) || 0; } catch (e) { return 0; }
  }
  function syncBadge() {
    var unread = latest > seen();
    document.querySelectorAll('[data-forum-badge]').forEach(function (b) { b.hidden = !unread; });
  }
  function updateBadge(t, opened) {
    latest = Math.max(t || 0, opened ? latest : 0);
    if (opened) { try { localStorage.setItem(seenKey, String(Math.max(seen(), latest))); } catch (e) {} }
    syncBadge();
  }
  function poll() {
    if (!user || dialog.open || document.hidden) return;
    api('GET', '/api/forum?summary=1').then(function (r) { if (r._code === 200 && !dialog.open) updateBadge(r.latest, false); }).catch(function () {});
  }
  function time(t) {
    var mins = Math.max(0, Math.floor((Date.now() - t) / 60000));
    if (mins < 1) return '刚刚';
    if (mins < 60) return mins + ' 分钟前';
    return new Date(t).toLocaleString('zh-CN', { month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit' });
  }
  function loading() { view.innerHTML = '<p class="forum-empty" role="status">读取中…</p>'; }
  function fail(r, action) {
    var message = r?.error || '连不上论坛，请稍后重试。';
    view.innerHTML = '<p class="forum-empty">' + esc(message) + ' <button type="button" class="btn" data-forum-action="' + action + '">重试</button></p>';
  }
  function drawHeader() {
    header.innerHTML = mode === 'list' ? '<form class="forum-search" data-forum-search><input type="search" name="q" maxlength="' +
      limits.titleLimit + '" placeholder="搜索帖子" aria-label="搜索帖子" value="' + esc(list.query) + '"><button class="btn" type="submit">搜索</button></form>' +
      '<button class="btn primary" type="button" data-forum-action="compose"' + (user && Object.keys(categories).length ? '' : ' disabled') + '>发帖</button>' :
      '<button class="btn" type="button" data-forum-action="list">‹ 返回帖子列表</button>';
    header.hidden = !user;
  }
  function categoryButtons() {
    return Object.entries({ '':'全部帖子', ...categories }).map(function ([key, text]) {
      return '<button type="button" data-forum-category="' + key + '" aria-pressed="' + (key === list.category) + '">' + text + '</button>';
    }).join('');
  }
  function profile(post) {
    if (post.removed) return '<span class="forum-author">原帖已删除</span>';
    var logo = A.avatarInner(post.avatar, post.name || post.user);
    var title = post.title && A.titleName(post.title);
    return '<span class="forum-author"><span class="pav">' + logo + '</span><span><b>' + esc(post.name) + '</b>' +
      '<small>@' + esc(post.user) + (title ? ' · ' + esc(title) : '') + '</small></span></span>';
  }
  function drawList(restore) {
    var current = view.querySelector('.forum-scroll');
    var y = restore ? list.offset : current?.scrollTop || 0, active = document.activeElement;
    var focusedCategory = active?.dataset?.forumCategory;
    var rows = list.rows.map(function (post) {
      return '<li><button type="button" class="forum-thread-link" data-forum-thread="' + esc(post.id) + '"><span class="forum-thread-main">' +
        '<span class="forum-list-label">' + esc(categories[post.category]) + (post.legacy ? ' · 讨论区旧帖' : '') + '</span><strong>' + esc(post.topic) +
        '</strong>' + (post.text ? '<span class="forum-excerpt">' + esc(post.text) + '</span>' : '') + '</span><span class="forum-list-meta">' +
        profile(post) + '<span class="forum-count">' + post.replyCount + ' 回复 · ' + post.reactions.like.count + ' 赞 · ' + time(post.updated) + '</span></span></button></li>';
    }).join('');
    view.innerHTML = '<div class="forum-index"><nav class="forum-categories" aria-label="论坛板块">' + categoryButtons() +
      '</nav><div class="forum-scroll" tabindex="0">' + (rows ? '<ul class="forum-threads">' + rows + '</ul>' :
        '<p class="forum-empty">' + (list.query ? '没有找到相关帖子。' : '这个板块还没有帖子。') + '</p>') +
      (list.next ? '<button class="btn forum-more" type="button" data-forum-action="more-list">加载更多帖子</button>' : '') + '</div></div>';
    view.querySelector('.forum-scroll').scrollTop = y;
    if (focusedCategory != null) view.querySelector('[data-forum-category="' + focusedCategory + '"]')?.focus({ preventScroll:true });
  }
  async function fetchList(append) {
    var serial = ++request, category = list.category, q = list.query;
    mode = 'list';
    if (!append) { announce(''); drawHeader(); loading(); }
    var params = new URLSearchParams({ category:category, q:q });
    if (append) params.set('before', list.next);
    var reply;
    try { reply = await api('GET', '/api/forum?' + params); } catch (e) {}
    if (serial !== request || !dialog.open) return;
    if (reply?._code !== 200) {
      if (append) announce(reply?.error || '没能加载更多帖子，请重试。');
      else fail(reply, 'reload-list');
      return;
    }
    me = reply.me; categories = reply.categories; emotes = reply.emotes; limits = reply;
    list.rows = append ? list.rows.concat(reply.threads.filter(function (row) { return !list.rows.some(function (p) { return p.id === row.id; }); })) : reply.threads;
    list.next = reply.next; updateBadge(reply.latest, true);
    if (!append) drawHeader();
    drawList(false);
    if (!append) view.querySelector('[data-forum-category][aria-pressed="true"]').focus({ preventScroll:true });
  }
  function reactions(post) {
    var values = post.reactions, options = ['like'].concat(Object.keys(emotes).filter(function (key) { return values[key].count; }));
    return options.map(function (key) {
      var reaction = values[key], name = key === 'like' ? '点赞' : emotes[key];
      return '<button type="button" data-forum-react="' + key + '" aria-pressed="' + reaction.selected + '" aria-label="' + esc(name) + '，' + reaction.count +
        ' 次">' + (key === 'like' ? '♡ 点赞' : name) + ' <span>' + reaction.count + '</span></button>';
    }).join('');
  }
  function emojiButton(action) {
    return '<details class="forum-emotes"><summary>表情</summary><div role="group" aria-label="选择表情">' + Object.entries(emotes).map(function ([key, emoji]) {
      return '<button type="button" data-forum-' + action + '="' + key + '" aria-label="' + emoji + '">' + emoji + '</button>';
    }).join('') + '</div></details>';
  }
  function postHTML(post, root) {
    var replyAllowed = !thread.thread.removed && !thread.full;
    return '<article class="forum-post" data-forum-post="' + esc(post.id) + '">' + (root ? '<h3>' + esc(post.topic) + '</h3>' : '') +
      '<header>' + profile(post) + (post.removed ? '' : '<time datetime="' + new Date(post.t).toISOString() + '">' + time(post.t) + '</time>') + '</header>' +
      (post.replyTo ? '<div class="forum-reply-to">回复 ' + esc(post.replyTo) + '</div>' : '') +
      (post.text ? '<div class="forum-message">' + esc(post.text) + '</div>' : '') +
      (!post.removed ? '<div class="forum-post-actions"><div class="forum-reactions">' + reactions(post) + '</div>' + emojiButton('emoji') +
      (replyAllowed ? '<button type="button" data-forum-reply>回复</button>' : '') +
      (post.user === me ? '<button type="button" class="forum-delete" data-forum-delete>删除</button>' : '') + '</div>' : '') + '</article>';
  }
  function replyDraft(id) {
    if (!drafts.has(id)) drafts.set(id, { text:'', replyTo:null, who:'' });
    return drafts.get(id);
  }
  function replyForm() {
    if (thread.thread.removed || thread.full) return '<p class="forum-empty">' + (thread.full ? '回复已满。' : '这篇帖子已关闭回复。') + '</p>';
    var reply = replyDraft(thread.thread.id);
    return '<form class="forum-editor" data-forum-submit="reply"><label>回复帖子<textarea name="text" rows="3" placeholder="写下你的回复…" required>' +
      esc(reply.text) + '</textarea></label><p class="forum-target"' + (reply.replyTo ? '' : ' hidden') + '><span>' +
      (reply.replyTo ? '回复 ' + esc(reply.who) : '') + '</span><button type="button" data-forum-action="cancel-reply">取消指定回复</button></p>' +
      editorFooter('发布回复', limits.replyLimit, reply.text) + '</form>';
  }
  function editorFooter(name, limit, text) {
    return '<div class="forum-editor-foot">' + emojiButton('insert') + '<output data-forum-count>' + Array.from(text).length + ' / ' +
      limit + '</output><button class="btn primary" type="submit">' + name + '</button></div>';
  }
  function drawThread(older) {
    var existing = view.querySelector('.forum-scroll');
    var oldHeight = existing?.scrollHeight || 0, oldTop = existing?.scrollTop || 0;
    view.innerHTML = '<div class="forum-scroll forum-reading" tabindex="0">' + postHTML(thread.thread, true) +
      '<section class="forum-replies" aria-label="帖子回复"><h3>回复 <span>' + thread.thread.replyCount + '</span></h3>' +
      (thread.next ? '<button class="btn forum-more" type="button" data-forum-action="older">加载较早的回复</button>' : '') +
      (thread.replies.length ? thread.replies.map(function (p) { return postHTML(p, false); }).join('') : '<p class="forum-empty">暂无回复。</p>') +
      '</section>' + replyForm() + '</div>';
    var scroll = view.querySelector('.forum-scroll');
    if (older) scroll.scrollTop = oldTop + Math.max(0, scroll.scrollHeight - oldHeight);
  }
  async function openThread(id, older, revealReply) {
    var serial = ++request;
    mode = 'thread';
    if (!older) { drawHeader(); loading(); }
    var params = new URLSearchParams({ id:id });
    if (older) params.set('before', thread.next);
    var reply;
    try { reply = await api('GET', '/api/forum-thread?' + params); } catch (e) {}
    if (serial !== request || !dialog.open) return;
    if (reply?._code !== 200) {
      if (older) announce(reply?.error || '没能加载较早的回复，请重试。');
      else fail(reply, 'list');
      return;
    }
    if (older) reply.replies = reply.replies.concat(thread.replies.filter(function (p) { return !reply.replies.some(function (row) { return row.id === p.id; }); }));
    thread = reply; announce('');
    drawThread(older);
    if (revealReply) view.querySelector('.forum-replies .forum-post:last-child')?.scrollIntoView({ block:'nearest' });
    else if (!older) view.querySelector('.forum-scroll').focus({ preventScroll:true });
  }
  function compose() {
    ++request; mode = 'compose'; announce(''); drawHeader();
    if (list.category) draft.category = list.category;
    view.innerHTML = '<div class="forum-scroll forum-reading"><form class="forum-editor" data-forum-submit="create"><label>板块<select name="category">' +
      Object.entries(categories).map(function ([key,name]) { return '<option value="' + key + '"' + (key === draft.category ? ' selected' : '') + '>' + name + '</option>'; }).join('') +
      '</select></label><label>标题<input type="text" name="topic" maxlength="' + limits.titleLimit + '" required value="' + esc(draft.topic) +
      '"></label><label>正文<textarea name="text" rows="7" required>' + esc(draft.text) + '</textarea></label>' +
      editorFooter('发布帖子', limits.textLimit, draft.text) + '</form></div>';
    view.querySelector('[name="topic"]').focus({ preventScroll:true });
  }
  function syncDraft(form) {
    var isNew = form.dataset.forumSubmit === 'create', text = form.elements.text.value;
    if (isNew) {
      draft = { category:form.elements.category.value, topic:form.elements.topic.value, text:text };
    } else replyDraft(thread.thread.id).text = text;
    form.querySelector('[data-forum-count]').textContent = Array.from(text).length + ' / ' + (isNew ? limits.textLimit : limits.replyLimit);
  }
  function setReply(post) {
    var form = view.querySelector('[data-forum-submit="reply"]');
    if (!form) return;
    var draft = replyDraft(thread.thread.id), root = !post || post.id === thread.thread.id;
    draft.replyTo = root ? null : post.id; draft.who = root ? '' : post.name;
    var target = form.querySelector('.forum-target');
    target.hidden = root; target.querySelector('span').textContent = root ? '' : '回复 ' + post.name;
    form.elements.text.focus();
  }
  async function changePost(body, button) {
    button.disabled = true;
    var reply;
    try { reply = await api('POST', '/api/forum-action', body); }
    catch (e) { announce('连不上论坛，请稍后重试。'); }
    finally { if (button.isConnected) button.disabled = false; }
    if (reply?._code === 200) return reply;
    if (reply) announce(reply.error || '操作未完成，请重试。');
    return null;
  }
  function returnToList() {
    if (list.rows.length) {
      ++request; mode = 'list'; drawHeader(); drawList(true);
      view.querySelector('.forum-scroll').focus({ preventScroll:true });
    } else fetchList(false);
  }
  dialog.addEventListener('input', function (e) {
    var form = e.target.closest('[data-forum-submit]');
    if (form) syncDraft(form);
  });
  dialog.addEventListener('submit', async function (e) {
    var form = e.target;
    if (form.matches('[data-forum-search]')) {
      e.preventDefault(); list.query = form.elements.q.value.trim(); list.offset = 0; fetchList(false);
      return;
    }
    if (!form.matches('[data-forum-submit]')) return;
    e.preventDefault(); syncDraft(form); announce('');
    var creating = form.dataset.forumSubmit === 'create', id = !creating && thread.thread.id;
    var text = form.elements.text.value.trim();
    if (!text || Array.from(text).length > (creating ? limits.textLimit : limits.replyLimit)) { announce('请输入符合字数要求的正文。'); return; }
    var body = creating ? { action:'create', category:draft.category, topic:draft.topic, text:text } :
      { action:'reply', thread:id, text:text, replyTo:replyDraft(id).replyTo };
    var button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    var result = await changePost(body, button);
    if (!result) return;
    if (creating) { draft = { topic:'', text:'', category:body.category }; list.rows = []; }
    else { drafts.delete(id); list.rows = []; }
    if (form.isConnected && dialog.open) openThread(creating ? result.id : id, false, !creating);
  });
  dialog.addEventListener('click', async function (e) {
    var button = e.target.closest('button:not(:disabled)'); if (!button) return;
    var data = button.dataset, action = data.forumAction;
    if (action === 'compose') { list.offset = view.querySelector('.forum-scroll')?.scrollTop || 0; compose(); return; }
    if (action === 'list') { announce(''); returnToList(); return; }
    if (action === 'reload-list') { fetchList(false); return; }
    if (action === 'cancel-reply') { setReply(null); return; }
    if (action === 'older' || action === 'more-list') {
      button.disabled = true;
      if (action === 'older') await openThread(thread.thread.id, true);
      else await fetchList(true);
      if (button.isConnected) button.disabled = false;
      return;
    }
    if ('forumCategory' in data) { list.category = data.forumCategory; list.offset = 0; fetchList(false); return; }
    if (data.forumThread) { list.offset = view.querySelector('.forum-scroll').scrollTop; openThread(data.forumThread); return; }
    if (data.forumInsert) {
      var field = button.form.elements.text, icon = emotes[data.forumInsert];
      field.setRangeText(icon, field.selectionStart, field.selectionEnd, 'end');
      button.closest('details').open = false; syncDraft(button.form); field.focus(); return;
    }
    var article = button.closest('[data-forum-post]');
    if (!article || mode !== 'thread') return;
    var id = thread.thread.id, row = article.dataset.forumPost;
    var post = row === id ? thread.thread : thread.replies.find(function (p) { return p.id === row; });
    if (!post) return;
    if ('forumReply' in data) { setReply(post); return; }
    if ('forumDelete' in data) {
      if (!confirm(post.id === id ? '删除这篇帖子？' : '删除这条回复？')) return;
      var result = await changePost({ action:'delete', thread:id, id:row }, button);
      if (result && article.isConnected) { list.rows = []; if (result.removed) fetchList(false); else openThread(id); }
      return;
    }
    var key = data.forumEmoji || data.forumReact;
    if (!key || article.hasAttribute('aria-busy')) return;
    article.setAttribute('aria-busy', 'true');
    var r = await changePost({ action:'react', thread:id, id:row, key:key, selected:!post.reactions[key].selected }, button);
    article.removeAttribute('aria-busy');
    if (r && article.isConnected) {
      var focused = article.contains(document.activeElement), picker = article.querySelector('.forum-emotes');
      post.reactions = r.reactions;
      var cached = post.id === id && list.rows.find(function (p) { return p.id === id; });
      if (cached) cached.reactions = r.reactions;
      article.querySelector('.forum-reactions').innerHTML = reactions(post);
      picker.open = false;
      if (focused) (article.querySelector('[data-forum-react="' + key + '"]') || picker.querySelector('summary')).focus({ preventScroll:true });
    }
  });
  function open(from) {
    if (dialog.open) return;
    openedFrom = from;
    dialog.showModal();
    if (user) { list.offset = 0; fetchList(false); }
    else { header.hidden = true; view.innerHTML = '<p class="forum-empty">登录荆楚号后即可浏览和参与论坛。</p>'; }
  }
  trigger.addEventListener('click', function () { open(trigger); });
  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-open-forum]');
    if (link) open(link);
  });
  dialog.addEventListener('close', function () {
    ++request; announce('');
    if (openedFrom?.isConnected) openedFrom.focus({ preventScroll:true });
    openedFrom = null;
  });
  if (user) { setTimeout(poll, 3000); setInterval(poll, 120000); }
  window.HSFORUM = { syncBadge:syncBadge };
})();
