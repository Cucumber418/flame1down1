/* 系统面板沿用储存箱的标题栏。通过原按钮关窗，保留每个玩法的结算、取消和返回流程。 */
(function () {
  'use strict';
  var pages = '.summon-page,.challenge-page,.trade-page,.archive-page';
  var panels = [
    '.soc-dlg > .soc-box', '.soc-box[role="dialog"]', '.soc-box[role="alertdialog"]',
    '.cl-card', '.onboard-wrap > .onboard', 'dialog:not(.lightbox, .soc-dlg)', '.dm-win', '.rank-roster-box',
    '.ca-box', '.log-panel-box', '.grad-sheet-card', '.vn-endbox', '.ctd-box', '.mys-box', '.en-mbox > .en-card',
    '#statsbox', '#battle-info-panel', pages
  ].join(',');
  var heads = ':scope > :is(header, .bd-head, .dm-head, .wt-head, .news-top, .client-download-head, .sb-head, .crumb, .en-ch)';
  var innerHeads = ':scope > :is(.pp-body, .bag-detail) > header';
  var exits = '#prep-close, #pp-quit, [data-bp-back], [data-arena-home], [data-titles-back], [data-destination-back], [data-visitclose], [data-tx]';
  var pending = new Set();
  var frame = 0;

  function buttonName(button) {
    return (button.getAttribute('aria-label') || button.textContent || '').trim();
  }
  function dismissButton(box, panel) {
    var buttons = Array.from(box.querySelectorAll('button:not([data-system-proxy])')).filter(function (b) {
      if (b.closest(panels) !== panel || b.matches('[hidden], [inert]')) return false;
      var hidden = b.closest('[hidden], [inert]');
      return !hidden || hidden === panel || !panel.contains(hidden);
    });
    return buttons.find(function (b) { return /^(?:[×✕✖]$|关闭)/.test(buttonName(b)); }) || buttons.find(function (b) {
      return b.matches(exits) || /^(?:返回|取消|暂离|知道了|稍后再看)$/.test(buttonName(b)) ||
        panel.matches(pages) && /^‹\s*返回/.test(b.textContent.trim());
    });
  }
  function legacyHead(panel) {
    var title = panel.querySelector(':scope > :is(h1,h2,h3,h4)');
    var label = panel.getAttribute('aria-label') || panel.parentElement.getAttribute('aria-label');
    if (!title && !label) return null;
    var head = document.createElement('header');
    head.className = 'system-panel-head system-panel-legacy';
    if (title) head.appendChild(title);
    else {
      title = document.createElement('h2');
      title.textContent = label;
      head.appendChild(title);
    }
    panel.prepend(head);
    return head;
  }
  function refreshInsets(panel, head) {
    var s = getComputedStyle(panel);
    head.style.setProperty('--panel-edge-top', s.paddingTop);
    head.style.setProperty('--panel-edge-left', s.paddingLeft);
    head.style.setProperty('--panel-edge-right', s.paddingRight);
    head.classList.toggle('system-panel-sticky', s.overflowY === 'auto' || s.overflowY === 'scroll');
  }
  function decorate(panel) {
    if (!panel.isConnected) return;
    if (panel.matches(pages) && panel.closest('#dock-content')) { panel.classList.remove('system-panel'); return; }
    var head = panel.querySelector(heads) || panel.querySelector(innerHeads) || legacyHead(panel);
    if (!head) return;
    panel.classList.add('system-panel');
    head.classList.add('system-panel-head');
    if (getComputedStyle(head).display === 'block') head.classList.add('system-panel-inline');
    if (head.parentElement === panel) {
      head.classList.add('system-panel-edge');
      refreshInsets(panel, head);
    }
    var close = dismissButton(head, panel);
    head.querySelectorAll('.system-panel-close:not([data-system-proxy])').forEach(function (b) {
      if (b !== close) b.classList.remove('system-panel-close');
    });
    var proxy = head.querySelector(':scope > [data-system-proxy]');
    if (close) {
      if (proxy) proxy.remove();
      var name = buttonName(close);
      if (!close.hasAttribute('aria-label')) close.setAttribute('aria-label', /^[×✕✖]$/.test(name) ? '关闭面板' : name);
      close.classList.add('system-panel-close');
    } else {
      var action = dismissButton(panel, panel);
      if (!action) {
        if (proxy) proxy.remove();
      } else {
        if (!proxy) {
          proxy = document.createElement('button');
          proxy.type = 'button';
          proxy.className = 'system-panel-close';
          proxy.dataset.systemProxy = '';
          proxy.addEventListener('click', function (event) {
            event.stopPropagation();
            var original = dismissButton(panel, panel);
            if (original && !original.disabled) original.click();
          });
          head.appendChild(proxy);
        }
        proxy.setAttribute('aria-label', buttonName(action) || '关闭面板');
        if (proxy.disabled !== action.disabled) proxy.disabled = action.disabled;
        close = proxy;
      }
    }
    head.classList.toggle('system-panel-has-close', !!close);
  }
  function collect(node) {
    if (node.nodeType !== 1) return;
    var panel = node.closest(panels);
    if (panel) pending.add(panel);
    node.querySelectorAll(panels).forEach(function (child) { pending.add(child); });
  }
  function refresh() {
    frame = 0;
    var queue = Array.from(pending);
    pending.clear();
    queue.forEach(decorate);
  }
  function schedule() { if (pending.size && !frame) frame = requestAnimationFrame(refresh); }
  var observer = new MutationObserver(function (records) {
    records.forEach(function (record) {
      var panel = record.target.closest && record.target.closest(panels);
      if (panel) pending.add(panel);
      if (record.type === 'childList') record.addedNodes.forEach(collect);
      else if (record.attributeName === 'hidden' && !record.target.hidden) collect(record.target);
    });
    schedule();
  });
  observer.observe(document.body, { childList:true, subtree:true, attributes:true, attributeFilter:['disabled','hidden','inert'] });
  window.addEventListener('resize', function () { document.querySelectorAll(panels).forEach(collect); schedule(); });
  document.querySelectorAll(panels).forEach(decorate);
})();
