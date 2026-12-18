(function () {
  'use strict';
  var key = 'hs-crew-settings-v1';
  var defaults = { players:false, activity:true, broadcast:true, invites:true };
  var prefs = read();

  function read() {
    var saved;
    try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
    var result = {};
    Object.keys(defaults).forEach(function (name) {
      result[name] = typeof saved?.[name] === 'boolean' ? saved[name] : defaults[name];
    });
    return result;
  }
  function changed(name) { window.dispatchEvent(new CustomEvent('crew-settings-change', { detail:name })); }
  window.addEventListener('storage', function (event) {
    if (event.key !== key && event.key !== null) return;
    var before = prefs;
    prefs = read();
    Object.keys(prefs).forEach(function (name) { if (prefs[name] !== before[name]) changed(name); });
  });
  window.HSCREW = {
    hidden:function (name) { return prefs[name] === true; },
    set:function (name, value) {
      if (!Object.hasOwn(defaults, name) || typeof value !== 'boolean' || prefs[name] === value) return;
      prefs[name] = value;
      try { localStorage.setItem(key, JSON.stringify(prefs)); } catch (e) {}
      changed(name);
    }
  };
})();
