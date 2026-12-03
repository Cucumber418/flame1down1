/* 每个文件独立版本；浏览器沿用未更新素材的磁盘缓存。 */
(function () {
  'use strict';
  var files = {}, pending, refreshing, version = null;
  function url(src) {
    try { var u = new URL(src, location.href), hash = u.origin === location.origin && files[decodeURIComponent(u.pathname)]; if (hash) { u.searchParams.delete('build'); u.searchParams.set('asset',hash); return u.href; } } catch (e) {}
    return src;
  }
  function publish(worker) { if(worker)worker.postMessage({ type:'asset-manifest',files:files }); }
  function refresh() {
    if(location.protocol==='file:')return Promise.resolve(false);
    if(refreshing)return refreshing;
    refreshing=fetch('/api/assets',{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('manifest');return r.json();}).then(function(m){
      if(!m||!m.files||typeof m.files!=='object')return false;
      var changed=!!version&&version!==m.version;version=m.version;files=m.files;
      if('serviceWorker' in navigator)publish(navigator.serviceWorker.controller);
      return changed;
    }).catch(function(){return false;}).then(function(changed){refreshing=null;return changed;});
    return refreshing;
  }
  function init() {
    if (pending) return pending;
    if (location.protocol === 'file:') return Promise.resolve();
    pending=refresh().then(function(){
      if(!('serviceWorker' in navigator)||!version)return;
      var ready=navigator.serviceWorker.register('/asset-worker.js',{scope:'/',updateViaCache:'none'}).then(function(){return navigator.serviceWorker.ready;}).then(function(reg){publish(reg.active);}).catch(function(){});
      return Promise.race([ready,new Promise(function(resolve){setTimeout(resolve,2500);})]);
    });
    return pending;
  }
  window.HSASSETS = { init:init,refresh:refresh,url:url };
})();
