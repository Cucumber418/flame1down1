/* 精灵保育区的赠送面板与收礼提醒。 */
(function () {
  'use strict';
  var A = HSACC, H = HSUI, C = window.CLOUD, cfg = NURSERY_GIFTS;
  if (!C || !C.user()) return;
  var presets = ['祝孵化顺利，等你的好消息！', '给你带来了一位新伙伴。', '下次一起去星球上探险吧！'];
  var dialog, pendingSend, checking, latest, seen = new Set(), draftKey = 'hs-nursery-gift:' + C.user();
  try {
    var draft = JSON.parse(sessionStorage.getItem(draftKey));
    if (draft && GROW.giftableEssence(draft.k)) pendingSend = draft;
  } catch (e) {}
  function saveDraft(draft) {
    pendingSend = draft;
    try { if (draft) sessionStorage.setItem(draftKey, JSON.stringify(draft)); else sessionStorage.removeItem(draftKey); } catch (e) {}
  }

  function open(title, html, opener) {
    if (dialog) return;
    var d = document.createElement('div');
    d.id = 'nursery-gift-dialog'; d.className = 'soc-dlg';
    d.innerHTML = '<section class="soc-box ng-box" role="dialog" aria-modal="true" aria-labelledby="ng-title">' +
      '<header><h2 id="ng-title">' + title + '</h2><button type="button" class="btn ghost" data-ng-close aria-label="关闭">×</button></header>' + html + '</section>';
    document.body.appendChild(d);
    dialog = d;
    d.closeGift = function () {
      if (d.dataset.busy) return;
      d.remove();
      dialog = null;
      if (opener && opener.isConnected) opener.focus();
    };
    d.querySelector('[data-ng-close]').onclick = d.closeGift;
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); d.closeGift(); }
      if (e.key !== 'Tab') return;
      var stops = Array.from(d.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled)'));
      if (!stops.length) return;
      if (e.shiftKey && document.activeElement === stops[0]) { e.preventDefault(); stops[stops.length - 1].focus(); }
      if (!e.shiftKey && document.activeElement === stops[stops.length - 1]) { e.preventDefault(); stops[0].focus(); }
    });
    d.querySelector('[data-ng-close]').focus();
    return d;
  }
  function status(d, text) { d.querySelector('[data-ng-status]').textContent = text || ''; }
  function randomId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function item(k) { return '<span class="ng-icon">' + H.itemIcon(k) + '</span><b>' + H.esc(A.itemName(k)) + '</b>'; }
  function openSend(opener) {
    var inventory = A.acc().items || {};
    var keys = Object.keys(GROW.HATCH).filter(function (k) { return inventory[k] > 0; });
    var hasGift = keys.some(GROW.giftableEssence);
    var d = open('赠送精元', '<form class="ng-form"><div class="ng-body">' +
      '<label for="ng-to">送给谁</label><input id="ng-to" name="to" list="ng-players" maxlength="17" placeholder="选择船员或填写登录账号" autocomplete="off" required><datalist id="ng-players"></datalist>' +
      '<fieldset class="ng-choices"><legend>选择一份精元</legend><div class="nursery-essences">' +
      keys.map(function (k) {
        var enabled = GROW.giftableEssence(k);
        return '<label class="nursery-essence ng-choice' + (enabled ? '' : ' locked') + '"><input type="radio" name="essence" value="' + k + '"' +
          (enabled ? '' : ' disabled') + '>' + item(k) + '<small>' + (enabled ? '持有 ' + A.fmt(inventory[k]) : '每账号限一只 · 不可赠送') + '</small></label>';
      }).join('') + '</div>' + (keys.length ? '' : '<p class="hint">你的储存里还没有精元。</p>') + '</fieldset>' +
      (CONTENT.playerChatEnabled ? '<label for="ng-note">寄语 <small>选填</small></label><textarea id="ng-note" name="note" maxlength="' + cfg.LIMIT + '" rows="2" placeholder="给对方留句话"></textarea>' +
      '<div class="ng-presets" aria-label="预设寄语">' + presets.map(function (p, i) {
        return '<button type="button" class="btn ghost" data-ng-preset="' + i + '">' + H.esc(p) + '</button>';
      }).join('') + '</div>' : '<input type="hidden" name="note" value="">') + '</div>' +
      '<footer class="soc-foot"><p role="status" data-ng-status></p><button type="submit" class="btn primary"' + (hasGift ? '' : ' disabled') + '>送出 1 个</button></footer></form>', opener);
    if (!d) return;
    var form = d.querySelector('form'), submit = d.querySelector('[type=submit]');
    if (pendingSend) {
      form.elements.to.value = pendingSend.to;
      if (CONTENT.playerChatEnabled) form.elements.note.value = pendingSend.note;
      var saved = form.querySelector('[value="' + pendingSend.k + '"]:not(:disabled)');
      if (saved) saved.checked = true;
    }
    C.api('GET', '/api/players').then(function (r) {
      if (!d.isConnected || !Array.isArray(r.players)) return;
      var list = d.querySelector('datalist');
      r.players.filter(function (p) { return !p.me && !p.noChar; }).forEach(function (p) {
        var option = document.createElement('option'); option.value = p.user; option.label = p.name + ' · @' + p.user; list.appendChild(option);
      });
    }).catch(function () {});
    if (CONTENT.playerChatEnabled) d.querySelector('.ng-presets').onclick = function (e) {
      var b = e.target.closest('[data-ng-preset]');
      if (b && !d.dataset.busy) form.elements.note.value = presets[Number(b.dataset.ngPreset)];
    };
    form.onsubmit = function (e) {
      e.preventDefault();
      var to = form.elements.to.value.trim().replace(/^@/, ''), choice = form.elements.essence, note = form.elements.note.value.trim();
      var k = choice && choice.value;
      if (!to || !k) return status(d, '请选择收礼船员和精元。');
      if (to.toLowerCase() === C.user().toLowerCase()) return status(d, '请选择另一位船员。');
      if (d.dataset.busy) return;
      if (!pendingSend || pendingSend.to !== to || pendingSend.k !== k || pendingSend.note !== note) {
        saveDraft({ a:'send', to:to, k:k, note:note, id:randomId() });
      }
      d.dataset.busy = '1'; submit.disabled = true;
      status(d, '正在寄出…');
      A.nurseryGiftTx(pendingSend, function (r) {
        saveDraft(null);
        delete d.dataset.busy;
        d.closeGift(); A.toast('已送给「' + r.name + '」1 个' + A.itemName(k) + '。');
      }, function (err) {
        delete d.dataset.busy; submit.disabled = false; status(d, err);
      });
    };
  }

  function openInbox(gifts, more, opener) {
    var d = open(gifts.length ? '收到的精元礼物' : '收到的礼物', '<div class="ng-body" data-ng-gift-list>' +
      (gifts.length ? '<ul class="ng-incoming">' + gifts.map(function (g) {
        return '<li><div class="ng-present">' + item(g.k) + '<em>×1</em></div><div class="ng-sender">来自 <b>' +
          H.esc(g.name) + '</b> <small>@' + H.esc(g.from) + '</small></div>' +
          (CONTENT.playerChatEnabled && g.note ? '<p class="ng-note">' + H.esc(g.note) + '</p>' : '') + '</li>';
      }).join('') + '</ul>' : '<p class="hint">目前没有待收的精元。</p>') + '</div>' +
      '<footer class="soc-foot"><p role="status" data-ng-status>' + (more ? '收下这批后还可以查看下一批。' : '') +
      '</p><button type="button" class="btn ghost" data-ng-later>' + (gifts.length ? '稍后' : '关闭') + '</button>' +
      (gifts.length ? '<button type="button" class="btn primary" data-ng-claim>收下' + (gifts.length > 1 ? '这 ' + gifts.length + ' 份' : '') + '</button>' : '') + '</footer>', opener);
    if (!d) return;
    gifts.forEach(function (g) { seen.add(g.id); });
    var later = d.querySelector('[data-ng-later]'), claim = d.querySelector('[data-ng-claim]');
    later.onclick = d.closeGift;
    if (!claim) return;
    claim.onclick = function () {
      if (d.dataset.busy) return;
      d.dataset.busy = '1'; claim.disabled = later.disabled = true;
      status(d, '正在收下…');
      A.nurseryGiftTx({ a:'claim', ids:gifts.map(function (g) { return g.id; }) }, function (r) {
        latest = null;
        delete d.dataset.busy;
        claim.remove(); later.disabled = false;
        later.textContent = more ? '查看下一批' : '完成';
        later.onclick = function () { d.closeGift(); if (more) check(true, opener); };
        later.focus();
        status(d, r.got.length ? '精元已放入储存。' : '这批精元已经收下。');
        if (r.got.length) {
          var rows = d.querySelectorAll('.ng-incoming li');
          gifts.forEach(function (g, i) { if (r.got.indexOf(g.id) >= 0) rows[i].classList.add('ng-received'); });
          HSREWARD.reveal(d, '.ng-received');
        }
      }, function (err) {
        delete d.dataset.busy; claim.disabled = later.disabled = false; status(d, err);
      });
    };
  }
  function available() {
    return !document.hidden && !A.inBattle() && !A.resumePending() && A.activity().kind !== 'story' &&
      !document.querySelector('.soc-dlg, .cloud-dlg, .en-modal, dialog[open]');
  }
  function showNew() {
    if (latest && available() && latest.gifts.some(function (g) { return !seen.has(g.id); })) openInbox(latest.gifts, latest.more);
  }
  function check(manual, opener) {
    if (!A.ready() || dialog || (!manual && !available())) return;
    if (checking) return manual ? checking.then(function () { return check(true, opener); }) : undefined;
    checking = C.api('GET', '/api/nursery-gifts').then(function (r) {
      if (!Array.isArray(r.gifts)) { if (manual) A.toast(r.error || '暂时无法查看礼物，请稍后重试。'); return; }
      latest = r;
      if (manual) openInbox(r.gifts, r.more, opener);
      else showNew();
    }).catch(function () { if (manual) A.toast('暂时无法查看礼物，请稍后重试。'); }).finally(function () { checking = null; });
    return checking;
  }
  document.addEventListener('click', function (event) {
    var b = event.target.closest('[data-nursery-gifts]');
    if (!b || !A.ready()) return;
    if (b.dataset.nurseryGifts === 'send') openSend(b);
    else check(true, b);
  });
  // 登录时检查，等其他弹窗或战斗结束后再展示；在线期间也能收到新礼物。
  var nextPoll = 0;
  function poll() {
    showNew();
    if (Date.now() < nextPoll) return;
    var req = check(false);
    if (req) nextPoll = Date.now() + 30000;
  }
  setTimeout(poll, 0);
  setInterval(poll, 3000);
  document.addEventListener('visibilitychange', poll);
})();
