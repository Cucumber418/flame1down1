/* 仅处理公开静态文件。存档、API和页面导航始终直连服务器。 */
'use strict';
var files = {}, loading;
function refresh() {
  if (loading) return loading;
  loading = fetch('/api/assets', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('manifest'); return r.json(); }).then(function (m) { files = m.files || {}; }).catch(function () {}).then(function () { loading = null; });
  return loading;
}
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(refresh().then(function () { return self.clients.claim(); })); });
self.addEventListener('message', function (e) { if (e.data && e.data.type === 'asset-manifest' && e.data.files) files = e.data.files; });
self.addEventListener('fetch', function (e) {
  var req = e.request, u = new URL(req.url);
  if (req.method === 'GET' && u.origin === self.location.origin && req.mode === 'navigate' && (u.pathname === '/' || u.pathname === '/index.html')) {
    e.respondWith(refresh().then(function () { return fetch(req, { cache:'no-cache' }); })); return;
  }
  if (req.method !== 'GET' || u.origin !== self.location.origin || req.mode === 'navigate' || u.pathname.indexOf('/api/') === 0 || !/^\/(?:images|audio|fonts|js|css)\//.test(u.pathname)) return;
  e.respondWith((Object.keys(files).length ? Promise.resolve() : refresh()).then(function () {
    var hash = files[decodeURIComponent(u.pathname)]; if (!hash) return fetch(req);
    u.searchParams.delete('build'); u.searchParams.set('asset', hash);
    // Range头原样传递，保留iPhone/Safari的音频分段播放。
    return fetch(new Request(u.href, req), { cache: 'force-cache' });
  }));
});
