/* ==========================================================
 * 关于及客户端入口
 * 依赖：cloud.js 的 window.CLOUD、game.js 的 window.HSACC、battle-ui.js 的 window.HSUI
 * ========================================================== */
(function () {
  'use strict';
  var H = window.HSUI;
  var $ = function (id) { return document.getElementById(id); };
  var esc = H ? H.esc : function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function dialog(cls, html) {
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'top-dlg';
    d.innerHTML = '<div class="soc-box ' + cls + '" role="dialog" aria-modal="true"><span class="tape l"></span><span class="tape r"></span>' + html + '</div>';
    var old = $('top-dlg'); if (old) old.remove();
    document.body.appendChild(d);
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-tx]')) d.remove(); });
    return d;
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('top-dlg')) $('top-dlg').remove(); });

  /* ---------- 客户端下载 ---------- */
  function isMac(ua) { return /Macintosh|Mac OS X/i.test(ua) && !(navigator.maxTouchPoints > 1); }
  function bindClientDownloads() {
    var ua = navigator.userAgent || '';
    var ios = /iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(ua) && navigator.maxTouchPoints > 1);
    // Android 已发布的安装包使用系统 WebView 的默认标识。
    var app = /Flame1DownClient\/|Flame1DownAndroid\/|\bwv\b/i.test(ua) || (/Android/i.test(ua) && /Version\/4\.0/i.test(ua));
    var button = $('client-btn'), panel = $('client-downloads');
    if (!button || !panel || !panel.showModal || !/^https?:$/.test(location.protocol) || ios || app) return;
    var platform = /Android/i.test(ua) ? 'android' : /Windows/i.test(ua) ? 'windows' : isMac(ua) ? 'mac' : '';
    var recommended = platform && panel.querySelector('[data-client-platform="' + platform + '"]');
    if (recommended) {
      recommended.querySelector('.client-recommend').hidden = false;
      if (platform === 'mac') recommended.open = true;
    }
    button.hidden = false;
    button.addEventListener('click', function () { if (!panel.open) panel.showModal(); });
    panel.addEventListener('click', function (e) { if (e.target === panel) panel.close(); });
    document.addEventListener('click', function (e) {
      if (!e.target.closest('[data-open-client-downloads]')) return;
      var about = $('top-dlg'); if (about) about.remove();
      button.click();
    });
  }
  bindClientDownloads();

  /* ---------- 关于 ---------- */
  function openAbout() {
    dialog('about-box',
      '<span class="step">关于本舰</span><h2>Flame1Down - 1</h2>' +
      '<p class="ab-lead">荆楚号自一册手绘图鉴启航。纸上的线条化作星海里的精灵，零散的念头渐渐聚成今天这艘船。</p>' +
      '<h4 class="ab-h">制作名录</h4>' +
      '<dl class="ab-credits">' +
        '<dt>程序主笔</dt><dd>Claude</dd>' +
        '<dt>程序设计</dt><dd>Vanber、Cucumber418</dd>' +
        '<dt>人物立绘</dt><dd>Threego（主美）</dd>' +
        '<dt>CG</dt><dd>Threego</dd>' +
        '<dt>剧情脚本</dt><dd>Cucumber418</dd>' +
        '<dt>精灵立绘</dt><dd>Cucumber418<small>多取材于二〇一九年的「黄尔号图鉴」，初时径以相机摄入，今正逐一描摹翻新。</small></dd>' +
        '<dt>配乐</dt><dd>BTTP（原创）、暂多借自「赛尔号」<small>童年旧曲，聊借一用，谨致谢忱。</small></dd>' +
      '</dl>' +
      '<h4 class="ab-h">本舰之约</h4>' +
      '<p>本作纯为热爱而生，不图分文之利，永不以之牟利。</p>' +
      '<h4 class="ab-h">致谢</h4>' +
      '<p>一舟行远，赖众桨同心。谨向每一位登船游玩的船员致以谢忱：诸位的每一场挑战、每一句意见，都是这艘船前行的风帆。你们的认可，是我们最大的动力。</p>' +
      '<div id="ab-client" hidden></div>' +
      '<h4 class="ab-h">登船须知</h4>' +
      '<p class="ab-note">本舰尚在试航，暂不打算广而告之，登船采取<b>邀请制</b>。还望诸位珍重此间清净，<b>请尽量不要把网址发到任何大群里</b>。若有好友想来，欢迎当面相邀，同舟共济。</p>' +
      '<div class="soc-foot"><button type="button" class="btn primary" data-tx="1">好的</button></div>');
    aboutClient();
  }
  // 电脑客户端：在客户端里显示版本；在电脑浏览器里介绍客户端（服务器上有安装包时给下载按钮，没有就指到 QQ 群文件）
  function aboutClient() {
    var box = $('ab-client'); if (!box) return;
    var ua = navigator.userAgent || '', mac = isMac(ua);
    var m = /Flame1DownClient\/([\d.]+)/.exec(ua);
    if (m) {
      box.innerHTML = '<h4 class="ab-h">电脑客户端</h4><p>你正在使用 ' + (mac ? 'macOS' : 'Windows') + ' 客户端 v' + esc(m[1]) +
        (mac ? '。在系统菜单栏可以刷新、全屏、缩放或修改服务器地址。' : '。按 Alt 可以显示菜单：刷新、全屏、缩放、修改服务器地址。') + '</p>';
      box.hidden = false; return;
    }
    if (!/^https?:$/.test(location.protocol)) return;
    if (mac) {
      box.innerHTML = '<h4 class="ab-h">macOS 客户端</h4><p>使用同一个账号登录，就能接着网页版的进度玩。</p>' +
        '<p><button type="button" class="btn primary" data-open-client-downloads>下载 macOS 客户端</button></p>';
      box.hidden = false; return;
    }
    if (!/Windows/i.test(ua)) return;
    fetch('/download/client.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (info) {
      if (!info || !info.version || !$('ab-client')) return;
      var mb = info.size ? '，约 ' + Math.round(info.size / 1048576) + ' MB' : '';
      box.innerHTML = '<h4 class="ab-h">电脑客户端</h4>' +
        '<p>荆楚号另备 Windows 客户端：独立窗口、自带手写字体、背景音乐无需先点页面。进度与网页版同在服务器上，登录同一账号即可接着玩。</p>' +
        (info.file ? '<p><a class="btn primary" href="/download/windows" style="display:inline-block;text-decoration:none;margin:2px 0">下载 Windows 客户端（v' + esc(info.version) + mb + '）</a></p>'
          : '<p>最新版 v' + esc(info.version) + ' 的安装包在<b>船员 QQ 群的群文件</b>里。</p>') +
        '<p class="ab-note">安装时若 Windows 提示「已保护你的电脑」，点「更多信息」，再点「仍要运行」即可。</p>';
      box.hidden = false;
    }).catch(function () {});
  }

  /* ---------- 讨论 ---------- */
  if ($('about-btn')) $('about-btn').addEventListener('click', openAbout);
  window.HSBOARD = { about:openAbout };
})();
