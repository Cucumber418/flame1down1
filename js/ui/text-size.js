/* Scale authored text sizes while keeping the game's viewport and artwork fixed. */
(function () {
  'use strict';
  if (document.documentElement.dataset.landscapeRedirect) return;
  var root = document.documentElement, key = 'hs-font-percent';
  var mobile = window.frameElement?.id === 'landscape-game';
  var percent = mobile ? 115 : 100;
  try {
    var saved = Number(localStorage.getItem(key));
    if (saved >= 90 && saved <= 130) percent = saved;
  } catch (e) {}

  function scaled(size) { return 'calc(' + size + ' * var(--game-font-scale))'; }
  var absoluteUnit = /(?:\d|\.)(?:px|rem|[sdl]?v[wh]|cq[wh]|pt|vmin|vmax)\b/i;
  function scaleRules(rules) {
    for (var rule of rules) {
      if (rule.type === CSSRule.STYLE_RULE) {
        var style = rule.style, size = style.getPropertyValue('font-size');
        if (absoluteUnit.test(size)) {
          style.setProperty('font-size', scaled(size), style.getPropertyPriority('font-size'));
        } else if (!size) {
          // A shorthand containing a font-family variable can defer longhand parsing.
          var font = style.getPropertyValue('font');
          var match = /(^|\s)(\d+(?:\.\d+)?px)(?=\/|\s)/.exec(font);
          if (match) style.setProperty('font', font.replace(match[0], match[1] + scaled(match[2])), style.getPropertyPriority('font'));
        }
      }
      if (rule.cssRules) scaleRules(rule.cssRules);
    }
  }
  function update() { root.style.setProperty('--game-font-scale', String(percent / 100)); }
  update();
  var prepared = false;
  function prepare() {
    if (prepared) return;
    for (var sheet of document.styleSheets) {
      if (!sheet.href || new URL(sheet.href).origin === location.origin || location.protocol === 'file:' && sheet.href.startsWith('file:')) {
        try { scaleRules(sheet.cssRules); } catch (e) { if (e.name !== 'SecurityError') throw e; }
      }
    }
    prepared = true;
  }
  if (percent !== 100) prepare();
  window.HSTEXT = {
    percent: function () { return percent; },
    scale: function () { return percent / 100; },
    set: function (value) {
      if (!Number.isFinite(value)) return;
      percent = Math.max(90, Math.min(130, Math.round(value / 5) * 5));
      if (percent !== 100) prepare();
      update();
      try { localStorage.setItem(key, String(percent)); } catch (e) {}
    }
  };
})();
