/* 船员论坛沿用 DATA_DIR/board.json，旧留言直接作为未分类的帖子读取。 */
'use strict';

var path = require('path');
var fs = require('fs');
var crypto = require('crypto');
var A = require('./accounts');
var CONTENT = require('../js/engine/content');

var FILE = path.join(A.DATA_DIR, 'board.json');
var MAX_POSTS = 2000, MAX_REPLIES = 300, TITLE_LIMIT = 60, TEXT_LIMIT = 2000, REPLY_LIMIT = 1000;
var CATEGORIES = { general:'闲聊交流', guide:'攻略心得', feedback:'建议与反馈' };
var EMOTES = { smile:'😄', love:'❤️', laugh:'😂', wow:'😮', sad:'😢', party:'🎉' };
var lastPost = new Map();

function load() {
  try {
    var data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (!Array.isArray(data.posts)) throw new Error('Invalid board data');
    return data;
  } catch (e) {
    if (e.code === 'ENOENT') return { posts:[] };
    throw e;
  }
}
function store(data) {
  var tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, FILE);
}
function gameInfo(u) {
  var acc = null;
  try { acc = JSON.parse(u.save?.data?.['hs-account-v1'] || 'null'); } catch (e) {}
  return { name: typeof acc?.name === 'string' ? acc.name.slice(0, 20) : u.name,
    title: typeof acc?.title === 'string' ? acc.title.slice(0, 20) : null };
}
function clean(value) {
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n').trim() : '';
}
function replies(post) { return post.replies || []; }
function activeAt(post) { return replies(post).at(-1)?.t || post.t; }
function category(post) { return Object.hasOwn(CATEGORIES, post.category) ? post.category : 'general'; }
function subject(post) {
  if (post.deleted) return '帖子已删除';
  return post.topic || Array.from(post.text.replace(/\s+/g, ' ')).slice(0, 42).join('') || '讨论区旧帖';
}
function reactionCounts(post, user) {
  var reactions = post.reactions || {};
  return Object.fromEntries(['like'].concat(Object.keys(EMOTES)).map(function (key) {
    var users = reactions[key] || [];
    return [key, { count:users.length, selected:users.includes(user) }];
  }));
}
function serializer(user) {
  var avatars = new Map();
  return function (p) {
    if (!p.deleted && !avatars.has(p.user)) avatars.set(p.user, require('./social').avatarOf(p.user));
    return { id:p.id, t:p.t, user:p.deleted ? null : p.user, name:p.deleted ? null : p.name,
      title:p.deleted ? null : p.title, text:p.deleted ? '' : p.text, removed:!!p.deleted,
      avatar:p.deleted ? null : avatars.get(p.user), reactions:reactionCounts(p, user) };
  };
}
function windowOf(posts, query, time, limit) {
  var before = query.get('before'), marker = before && /^(\d+):([a-z0-9_-]+)$/i.exec(before);
  var rows = posts.slice().sort(function (a, b) { return time(b) - time(a) || b.id.localeCompare(a.id); });
  if (marker) rows = rows.filter(function (x) { return time(x) < +marker[1] || time(x) === +marker[1] && x.id.localeCompare(marker[2]) < 0; });
  var page = rows.slice(0, limit), last = page.at(-1);
  return { rows:page, next:rows.length > limit && last ? time(last) + ':' + last.id : null };
}
function otherLatest(posts, user) {
  var latest = 0;
  posts.forEach(function (p) {
    if (!p.deleted && p.user !== user) latest = Math.max(latest, p.t);
    var r = replies(p).findLast(function (row) { return row.user !== user; });
    if (r) latest = Math.max(latest, r.t);
  });
  return latest;
}
function forumList(res, posts, query, user) {
  var latest = otherLatest(posts, user);
  if (query.get('summary') === '1') return A.reply(res, 200, { latest:latest });
  var selected = query.get('category'), search = Array.from((query.get('q') || '').trim().toLowerCase()).slice(0, TITLE_LIMIT).join('');
  var found = posts.filter(function (p) {
    return (!Object.hasOwn(CATEGORIES, selected) || selected === category(p)) &&
      (!search || [subject(p), p.deleted ? '' : p.text, p.deleted ? '' : p.name].some(function (text) { return String(text).toLowerCase().includes(search); }));
  });
  var page = windowOf(found, query, activeAt, 20), send = serializer(user);
  var threads = page.rows.map(function (p) {
    var row = send(p);
    row.text = Array.from(row.text.replace(/\s+/g, ' ')).slice(0, 110).join('');
    return Object.assign(row, { topic:subject(p), category:category(p), replyCount:replies(p).length, updated:activeAt(p), legacy:!p.topic && !p.deleted });
  });
  A.reply(res, 200, { me:user, threads:threads, next:page.next, latest:latest, categories:CATEGORIES, emotes:EMOTES, titleLimit:TITLE_LIMIT, textLimit:TEXT_LIMIT, replyLimit:REPLY_LIMIT });
}
function forumThread(res, posts, query, user) {
  var post = posts.find(function (p) { return p.id === query.get('id'); });
  if (!post) return A.reply(res, 404, { error:'这篇帖子已经不在了。' });
  var send = serializer(user), all = replies(post), page = windowOf(all, query, function (p) { return p.t; }, 20);
  var names = new Map(all.map(function (r) { return [r.id, r.name]; }));
  A.reply(res, 200, { thread:Object.assign(send(post), { topic:subject(post), category:category(post), replyCount:all.length }),
    replies:page.rows.reverse().map(function (p) {
      return Object.assign(send(p), { replyTo:p.replyTo ? names.get(p.replyTo) || '已删除的回复' : null });
    }), next:page.next, full:all.length >= MAX_REPLIES });
}
function addPost(data, u, text, topic, selected, parent, replyTo, pause) {
  var now = Date.now(), wait = pause - (now - (lastPost.get(u.name) || 0));
  if (wait > 0) return { status:429, error:'发得太快了，请 ' + Math.ceil(wait / 1000) + ' 秒后再试。' };
  var g = gameInfo(u);
  var post = { id:crypto.randomBytes(6).toString('hex'), t:now, user:u.name, name:g.name, title:g.title, text:text };
  if (parent) {
    if (replyTo) post.replyTo = replyTo;
    if (!parent.replies) parent.replies = [];
    parent.replies.push(post);
  } else {
    if (topic) { post.topic = topic; post.category = selected; }
    data.posts.push(post);
    if (data.posts.length > MAX_POSTS) data.posts = data.posts.slice(-MAX_POSTS);
  }
  store(data);
  lastPost.set(u.name, now);
  return { ok:true, id:post.id, post:serializer(u.name)(post) };
}
function forumAction(data, u, body) {
  var posts = data.posts, action = body.action, user = u.name;
  var thread = posts.find(function (p) { return p.id === body.thread; });
  if (action === 'create' || action === 'reply') {
    var text = clean(body.text), topic = clean(body.topic).replace(/\s+/g, ' '), creating = action === 'create';
    if (!text || Array.from(text).length > (creating ? TEXT_LIMIT : REPLY_LIMIT)) return { status:400, error:'请输入符合字数要求的正文。' };
    if (creating && (!topic || Array.from(topic).length > TITLE_LIMIT || typeof body.category !== 'string' || !Object.hasOwn(CATEGORIES, body.category)))
      return { status:400, error:'请填写标题并选择板块。' };
    var error = (creating && CONTENT.error(topic, '标题')) || CONTENT.error(text, '内容');
    if (error) return { status:400, error:error };
    if (!creating && (!thread || thread.deleted)) return { status:404, error:'这篇帖子已经关闭。' };
    if (!creating && replies(thread).length >= MAX_REPLIES) return { status:409, error:'这篇帖子的回复已满。' };
    if (!creating && body.replyTo && !replies(thread).some(function (r) { return r.id === body.replyTo; }))
      return { status:404, error:'这条回复已经不在了。' };
    return addPost(data, u, text, creating ? topic : null, body.category, creating ? null : thread, body.replyTo, 5000);
  }
  var post = thread && (body.id === thread.id ? thread : replies(thread).find(function (r) { return r.id === body.id; }));
  if (!post || post.deleted) return { status:404, error:'这条内容已经不在了。' };
  if (action === 'react') {
    var key = body.key;
    if (typeof key !== 'string' || (key !== 'like' && !Object.hasOwn(EMOTES, key)) || typeof body.selected !== 'boolean') return { status:400, error:'无效的表情。' };
    if (!post.reactions) post.reactions = {};
    var users = post.reactions[key] || [], next = users.filter(function (x) { return x !== user; });
    if (body.selected) next.push(user);
    post.reactions[key] = next;
    store(data);
    return { ok:true, reactions:reactionCounts(post, user) };
  }
  if (action === 'delete') {
    if (post.user !== user) return { status:403, error:'只能删除自己发表的内容。' };
    if (post !== thread) thread.replies = replies(thread).filter(function (r) { return r !== post; });
    else if (replies(thread).length) {
      post.deleted = true;
      post.text = '';
      delete post.topic;
      delete post.reactions;
    } else data.posts = posts.filter(function (p) { return p !== post; });
    store(data);
    return { ok:true, removed:!data.posts.includes(thread) };
  }
  return { status:400, error:'未知的论坛操作。' };
}

A.use(function (req, res, url) {
  var legacy = url === '/api/board' || url === '/api/board-del';
  if (!legacy && !['/api/forum', '/api/forum-thread', '/api/forum-action'].includes(url)) return false;
  var who = A.whoIs(req), u = who && A.loadUser(who.user);
  if (!u) { A.reply(res, 401, { error:'登录已失效，请重新登录。' }); return true; }
  function run(fn) {
    try { return fn(load()); } catch (e) {
      console.error('读取或保存论坛失败', e.message);
      return A.reply(res, 500, { error:'论坛暂时连不上，请稍后重试。' });
    }
  }
  if (req.method === 'GET' && ['/api/forum','/api/forum-thread','/api/board'].includes(url)) {
    var q = new URL(req.url, 'http://localhost').searchParams;
    run(function (data) {
      if (url === '/api/forum') return forumList(res, data.posts, q, u.name);
      if (url === '/api/forum-thread') return forumThread(res, data.posts, q, u.name);
      var n = Math.max(1, Math.min(100, parseInt(q.get('n'), 10) || 40)), before = +q.get('before') || Infinity;
      var list = data.posts.filter(function (p) { return !p.deleted && p.t < before; }), send = serializer(u.name);
      A.reply(res, 200, { me:u.name, posts:list.slice(-n).reverse().map(send), more:list.length > n, latest:data.posts.at(-1)?.t || 0, total:data.posts.length });
    });
    return true;
  }
  if (req.method !== 'POST' || !legacy && url !== '/api/forum-action') { A.reply(res, 405, { error:'不支持。' }); return true; }
  A.readBody(req, function (err, body) {
    if (err || !body || Array.isArray(body) || typeof body !== 'object') return A.reply(res, 400, { error:'请求格式不对。' });
    run(function (data) {
      var result;
      if (url === '/api/board') {
        var text = Array.from(clean(body.text)).slice(0, 300).join('');
        var error = CONTENT.error(body.text, '内容');
        result = error || !text ? { status:400, error:error || '留言不能是空的。' } : addPost(data, u, text, null, null, null, null, 15000);
      } else if (url === '/api/board-del') result = forumAction(data, u, { action:'delete', id:body.id, thread:body.id });
      else result = forumAction(data, u, body);
      A.reply(res, result.status || 200, result);
    });
  });
  return true;
});

module.exports = { load:load, store:store, FILE:FILE };
