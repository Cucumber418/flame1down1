/* 孝感大厅的装置入口和竞技面板 */
(function () {
  'use strict';
  var builder = document.getElementById('builder'), bar = builder.querySelector('.modebar'), current = null, active = null, device = null;
  var $ = function (id) { return document.getElementById(id); }, esc = HSUI.esc;
  var portrait = '(max-width: 820px) and (orientation: portrait)';
  function cover() { return matchMedia(portrait).matches ? BG.xiaoganPortrait : BG.xiaogan; }
  var home = document.createElement('section'); home.id = 'arena-home';
  home.dataset.shipDeck = '孝感'; home.dataset.crewScene = 'ship:孝感'; home.setAttribute('aria-label', '孝感大厅');
  home.innerHTML = '<div class="arena-hall-stage"><div class="ship-scene-art"><picture><source media="' + portrait + '" srcset="' + BG.xiaoganPortrait +
    '"><img class="arena-hall-image" src="' + BG.xiaogan + '" alt=""></picture></div><div class="arena-hall-review"></div><div class="arena-hall-guests"></div>' +
    HSACC.shipSceneHeading('孝感大厅') + '<button type="button" class="arena-hall-guide" data-arena-story-menu aria-haspopup="dialog"><b>大厅支线</b></button></div><div class="arena-hall-arrows"></div>';
  builder.prepend(home);
  home.querySelector('.ship-scene-art').appendChild(bar);
  bar.className = 'arena-devices'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', '竞技装置');
  var contest = document.createElement('button'); contest.type = 'button'; contest.id = 'mode-contest'; contest.className = 'mode';
  bar.appendChild(contest);
  var ladder = document.createElement('button'); ladder.type = 'button'; ladder.id = 'mode-ladder'; bar.appendChild(ladder);
  var titles = { sandbox:'沙盒调试', rank:'平衡排位', ladder:'天梯赛', brawl:'精灵大乱斗', contest:'争霸赛' };
  Object.keys(titles).forEach(function (id) {
    var b = $('mode-' + id);
    b.className = 'arena-device'; b.dataset.arenaDevice = id;
    b.removeAttribute('role'); b.removeAttribute('aria-selected');
    b.setAttribute('aria-haspopup','dialog');
    b.innerHTML = '<b>' + titles[id] + '</b>' + (id === 'brawl' ? '<span hidden id="brawl-sub"></span>' : '');
  });
  var work = document.createElement('div'); work.id = 'arena-work'; work.hidden = true;
  work.innerHTML = '<section class="soc-box arena-mode-box" role="dialog" aria-modal="true" aria-labelledby="arena-mode-title">' +
    '<header class="arena-mode-head"><h2 id="arena-mode-title"></h2><button type="button" class="btn ghost" data-arena-home>‹ 返回孝感大厅</button></header>' +
    '<div id="arena-scroll"></div></section>';
  var content = work.querySelector('#arena-scroll');
  Array.from(builder.children).forEach(function (n) { if (n !== home) content.appendChild(n); }); builder.appendChild(work);
  var panels = document.createElement('div'); panels.id = 'arena-panels'; panels.hidden = true; builder.appendChild(panels);
  ['draft','trainset'].forEach(function (id) { panels.appendChild($(id)); });
  var options = document.createElement('div'); options.id = 'arena-options'; content.insertBefore(options, content.querySelector('.bagbox')); options.appendChild($('subbar')); options.appendChild($('sandbox-source'));
  var prompt = document.createElement('div'); prompt.id = 'arena-draft-prompt'; prompt.hidden = true;
  prompt.innerHTML = '<h3>选择本局阵容</h3><p class="hint">从两套阵容中选择一套出战</p><button type="button" class="btn primary" data-arena-draft>查看两套阵容</button>';
  $('bag').before(prompt);
  var tools = document.createElement('div'); tools.id = 'arena-team-tools';
  tools.innerHTML = '<button type="button" class="btn ghost" data-arena-training hidden>训练设置</button><button type="button" class="btn ghost" data-arena-training-mon hidden>切换精灵</button><button type="button" class="btn ghost" data-arena-backpack hidden>调整自己的背包</button>';
  $('bag').before(tools); $('btn-random').textContent = '随机阵容';
  var activity = document.createElement('section'); activity.id = 'arena-activity'; activity.hidden = true; content.appendChild(activity);
  var ladderData, ladderError = '', ladderRequest = 0;
  function renderLadder() {
    if (current !== 'ladder') return;
    var info = ladderData, queue = window.HSSOCIAL && HSSOCIAL.ladderStatus(), logged = !!(window.CLOUD && CLOUD.user());
    var n = HSACC.acc().mons.length, pool = info?.pool || 9, ban = info?.ban || 2;
    var top = (info?.top || []).filter(function (entry) { return !(entry.crew && window.HSCREW?.hidden('players')); });
    activity.innerHTML = '<div class="ladder-panel"><div class="ladder-summary"><div><small>天梯段位</small><strong>' + (info ? esc(info.tier) : '—') + '</strong></div>' +
      '<div><small>天梯积分</small><strong>' + (info ? info.score : '—') + '</strong></div><span>' + (info ? info.wins + ' 胜 · ' + info.losses + ' 负 · ' + info.draws + ' 平' : '') + '</span></div>' +
      '<div class="ladder-controls"><p>带 ' + pool + ' 只自己的精灵，各禁对方 ' + ban + ' 只，从剩下的 ' + (pool - ban) + ' 只里选 5 只。按实际练度进行 5v5 对战。</p>' +
      '<div class="row"><button type="button" class="btn primary" data-ladder-queue' + (!queue?.waiting && (!logged || n < pool) ? ' disabled' : '') + '>' + (queue?.waiting ? '取消匹配' : '开始匹配') + '</button>' +
      '<button type="button" class="btn ghost" data-arena-token>竞技代币商店</button>' + (info?.pending ? '<button type="button" class="btn" data-ladder-claim>领取 ' + info.pending + ' 代币</button>' : '') + '</div>' +
      '<p role="status" class="hint">' + esc(queue?.waiting ? '正在寻找分差不超过 ' + (info?.range || 150) + ' 分的玩家…' : queue?.reason || ladderError || (!logged ? '联网登录后可参加天梯赛。' : n < pool ? '还需收服 ' + (pool - n) + ' 只精灵才能参加。' : '胜利获 20 竞技代币，完成的平局或败局获 10 枚。')) + '</p></div>' +
      '<div class="ladder-board"><h3>天梯榜</h3>' + (top.length ? '<ol>' + top.map(function (row, i) { return '<li><span>' + (row.position || i+1) + '</span><b>' + esc(row.name) + '</b><small>' + esc(row.tier) + '</small><strong>' + row.score + '</strong></li>'; }).join('') + '</ol>' : '<p class="hint">' + (info ? '暂无可显示的排名' : '正在读取战绩…') + '</p>') + '</div></div>';
  }
  function loadLadder() {
    if (current !== 'ladder') return;
    renderLadder();
    if (!window.CLOUD || !CLOUD.user()) return;
    var ticket = ++ladderRequest;
    CLOUD.api('GET', '/api/ladder' + (window.HSCREW?.hidden('players') ? '?hideCrew=1' : '')).then(function (data) {
      if (ticket !== ladderRequest) return;
      if (!data.ok) throw new Error(data.error || '天梯战绩读取失败。');
      ladderData = data; ladderError = ''; renderLadder();
    }).catch(function () { if (ticket === ladderRequest) { ladderError = '天梯战绩暂时读不到。'; renderLadder(); } });
  }
  window.addEventListener('crew-settings-change', function (e) { if (e.detail === 'players') loadLadder(); });
  function locked(mode) {
    if (!HSACC.arenaOpen()) return '与 Dr.黄 聊完「孝感大厅」后开放。';
    if (mode === 'brawl' && !HSACC.brawlOpen()) {
      var story = HSACC.arenaStories().find(function (s) { return s.id === 'brawl'; });
      return story.open ? '完成 Dr.黄 的支线「精灵大乱斗」后开放。' : story.hint + '，再找 Dr.黄 聊聊。';
    }
    if (mode === 'contest' && !HSACC.contestOpen()) return '读完「降临芙罗拉」后开放争霸赛。';
    return '';
  }
  function refresh() {
    if (!HSACC.ready()) return;
    var arrows = home.querySelector('.arena-hall-arrows'), html = HSACC.arenaArrows();
    if (arrows.innerHTML !== html) arrows.innerHTML = html;
    var stories = HSACC.arenaStories(), guide = home.querySelector('[data-arena-story-menu]');
    guide.hidden = !stories.length;
    guide.toggleAttribute('data-has-story', stories.some(function (s) { return s.open; }));
    var review = home.querySelector('.arena-hall-review'), reviewHTML = HSACC.arenaReview();
    if (review.innerHTML !== reviewHTML) review.innerHTML = reviewHTML;
    var guests = home.querySelector('.arena-hall-guests'), visitorHTML = HSACC.arenaGuests();
    if (guests.innerHTML !== visitorHTML) guests.innerHTML = visitorHTML;
    Object.keys(titles).forEach(function (mode) {
      var b = $('mode-' + mode), reason = locked(mode);
      b.classList.toggle('locked', !!reason); b.title = reason || titles[mode];
    });
  }
  function storyMenu() {
    var d = modal('Dr.黄 · 大厅支线','<div class="arena-story-list">' + HSACC.arenaStories().map(function (s) {
      var hint = s.open ? s.started ? '继续剧情' : '开始剧情' : s.hint;
      return '<button type="button" class="btn arena-story" data-arena-story="' + s.id + '"' + (s.open ? '' : ' disabled') + '><b>' +
        esc(s.name) + '</b><span>' + esc(hint) + '</span></button>';
    }).join('') + '</div>');
    d.addEventListener('click',function (e) {
      var b = e.target.closest('[data-arena-story]');
      if (b && !b.disabled) { active.close(); HSACC.playArenaStory(b.dataset.arenaStory); }
    });
  }
  function sync() {
    if (!current || current === 'contest' || current === 'brawl' || current === 'ladder') return;
    var s = HSBATTLE.arenaState();
    builder.classList.toggle('arena-training', s.training); builder.classList.toggle('arena-own', s.own);
    prompt.hidden = !s.drafting; options.hidden = current !== 'sandbox';
    tools.querySelector('[data-arena-training]').hidden = !s.training;
    tools.querySelector('[data-arena-training-mon]').hidden = !s.training;
    tools.querySelector('[data-arena-backpack]').hidden = !s.own;
    tools.hidden = !s.training && !s.own;
  }
  function show(mode) {
    device = $('mode-' + mode);
    current = mode; home.inert = true; work.classList.add('soc-dlg'); work.hidden = false; builder.dataset.arenaMode = mode;
    $('arena-mode-title').textContent = titles[mode];
    var section = mode === 'contest' || mode === 'ladder' ? activity : mode === 'brawl' ? $('brawl') : null;
    Array.from(content.children).forEach(function (n) { n.classList.toggle('arena-event-hide', !!section && n !== section); });
    activity.hidden = section !== activity;
    activity.innerHTML = mode === 'contest' ? HSACC.contestHTML() : '';
    content.scrollTop = 0;
    work.querySelector('[data-arena-home]').focus({ preventScroll:true });
    sync();
    if (mode === 'ladder') { ladderData = null; ladderError = ''; loadLadder(); }
  }
  function back() {
    if (active) active.close();
    current = null; home.inert = false; work.hidden = true; work.classList.remove('soc-dlg'); activity.innerHTML = ''; delete builder.dataset.arenaMode;
    if (device) device.focus({ preventScroll:true });
    device = null;
  }
  bar.addEventListener('click',function (e) {
    var b = e.target.closest('[data-arena-device]');
    if (!b) return;
    var mode = b.dataset.arenaDevice, message = locked(mode);
    if (!message) return;
    e.stopPropagation();
    modal(titles[mode],'<p>' + esc(message) + '</p>' +
      (mode !== 'contest' || !HSACC.arenaOpen() ? '<button type="button" class="btn primary" data-arena-story-menu>查看大厅支线</button>' : ''));
  },true);
  Object.keys(titles).forEach(function (mode) { $('mode-' + mode).addEventListener('click',function () { show(mode); }); });
  function open(mode) { if (titles[mode]) $('mode-' + mode).click(); }
  work.addEventListener('click',function (e) { if (e.target === work) back(); });
  work.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ladder-queue]');
    if (b && !b.disabled && window.HSSOCIAL) {
      if (HSSOCIAL.ladderStatus().waiting) HSSOCIAL.ladderCancel();
      else { b.disabled = true; HSSOCIAL.ladderStart(); }
    }
    if (e.target.closest('[data-ladder-claim]')) HSACC.ladderReward(loadLadder, function (err) { ladderError = err; renderLadder(); });
  });
  work.addEventListener('keydown',function (e) {
    if (!active && e.key === 'Escape') { e.preventDefault(); back(); }
    if (active || e.key !== 'Tab') return;
    var list = Array.from(work.querySelectorAll('button,input,select,a,summary')).filter(function (n) { return !n.disabled && n.getClientRects().length; });
    var first = list[0], last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  function modal(title, html, onClose, kind) {
    if (active) active.close();
    var d = document.createElement('div'); d.className = 'soc-dlg'; d.id = 'arena-details';
    d.innerHTML = '<section class="soc-box arena-details' + (kind==='choose'||kind==='skills'?' arena-editor':kind==='stats'?' arena-weekly-stats':'') + '" role="dialog" aria-modal="true" aria-labelledby="arena-details-title"><header><h2 id="arena-details-title">' + title + '</h2><button type="button" class="btn ghost" data-arena-close aria-label="关闭面板">×</button></header><div class="arena-details-body">' + html + '</div></section>';
    var prev = document.activeElement;
    function close() { if (!d.isConnected) return; if (onClose) onClose(); d.remove(); document.removeEventListener('keydown', key); if (active && active.el === d) active = null; if (prev && prev.isConnected) prev.focus({preventScroll:true}); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') { var list = Array.from(d.querySelectorAll('button,input,select,a,summary')).filter(function (n) { return !n.disabled && n.getClientRects().length; }); var first=list[0],last=list[list.length-1]; if (e.shiftKey && document.activeElement===first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement===last) { e.preventDefault(); first.focus(); } } }
    d.addEventListener('click', function (e) { if (e.target===d || e.target.closest('[data-arena-close]')) close(); });
    document.addEventListener('keydown',key); document.body.appendChild(d); active={el:d,close:close,kind:kind}; d.querySelector('[data-arena-close]').focus(); return d;
  }
  function weeklyStats() {
    var d=modal('每周排位精灵榜','<div class="rank-week-tools"><div role="group" aria-label="统计周期"><button type="button" class="btn primary" data-rank-week="current">本周</button><button type="button" class="btn ghost" data-rank-week="previous">上周</button></div><button type="button" class="btn ghost" data-rank-refresh>刷新</button></div><p class="hint" data-rank-period>正在读取…</p><label class="rank-week-search">搜索精灵<input type="search" data-rank-search placeholder="输入精灵名称" aria-label="搜索榜单精灵"></label><div class="rank-week-scroll" data-rank-rows></div><p class="hint rank-week-note">北京时间每周一更新周期。按玩家出战阵容统计，同场同系计一次；平局计入总场数。记录从本功能上线开始积累。</p>',null,'stats'),scope='current',data=null,ticket=0,query='';
    function rows() {
      var box=d.querySelector('[data-rank-rows]');if(!data)return;
      var list=data.rows.map(function(r,i){return Object.assign({position:i+1},r);}).filter(function(r){var s=SPMAP[r.sid];return !query||r.name.indexOf(query)>=0||s&&(s.evo||[]).some(function(e){return(e.n||'').indexOf(query)>=0;});});
      box.innerHTML='<table class="rank-week-table"><thead><tr><th>排名</th><th>精灵</th><th>总场数</th><th>胜率</th></tr></thead><tbody>'+list.map(function(r){return '<tr><td>'+(r.games?r.position:'—')+'</td><td><span class="rank-week-mon"><img src="'+r.img+'" alt=""><b>'+esc(r.name)+'</b></span></td><td>'+r.games+'</td><td title="'+r.wins+'胜 / '+r.losses+'负 / '+r.draws+'平"><strong>'+(r.rate==null?'—':(r.rate*100).toFixed(1)+'%')+'</strong></td></tr>';}).join('')+'</tbody></table>'+(!list.length?'<p class="hint">没有找到这只精灵</p>':'');
    }
    function load() {
      var t=++ticket;data=null;d.querySelector('[data-rank-rows]').innerHTML='<p class="hint" role="status">正在读取排位记录…</p>';
      d.querySelectorAll('[data-rank-week]').forEach(function(b){b.classList.toggle('primary',b.dataset.rankWeek===scope);b.classList.toggle('ghost',b.dataset.rankWeek!==scope);b.setAttribute('aria-pressed',b.dataset.rankWeek===scope);});
      if(!window.CLOUD||!CLOUD.user()){d.querySelector('[data-rank-period]').textContent='联网登录后可查看全服排位统计';d.querySelector('[data-rank-rows]').innerHTML='';return;}
      CLOUD.api('GET','/api/rank-stats?week='+scope).then(function(r){if(!d.isConnected||t!==ticket)return;if(!r.ok)throw new Error(r.error||'读取失败');data=r;d.querySelector('[data-rank-period]').textContent=r.start+' — '+r.end+' · '+r.season+' · 共 '+r.games+' 场排位';rows();}).catch(function(){if(d.isConnected&&t===ticket){d.querySelector('[data-rank-period]').textContent='暂时读不到排行，请点击刷新重试';d.querySelector('[data-rank-rows]').innerHTML='';}});
    }
    d.addEventListener('click',function(e){var b=e.target.closest('[data-rank-week]');if(b){scope=b.dataset.rankWeek;load();}else if(e.target.closest('[data-rank-refresh]'))load();});
    d.addEventListener('input',function(e){if(e.target.matches('[data-rank-search]')){query=e.target.value.trim();rows();}});load();
  }
  function panel(id, title) {
    var node=$(id), d=modal(title, '<div class="arena-existing-panel"></div>', function () { panels.appendChild(node); if (id==='trainset') HSBATTLE.renderMode(); }, id);
    d.querySelector('.arena-existing-panel').appendChild(node);
  }
  function pager(page, pages, attr) { return '<nav class="arena-pager" aria-label="翻页"><button type="button" class="btn ghost" ' + attr + '="-1"' + (!page?' disabled':'') + '>‹ 上一页</button><span>' + (page+1) + ' / ' + pages + '</span><button type="button" class="btn ghost" ' + attr + '="1"' + (page+1>=pages?' disabled':'') + '>下一页 ›</button></nav>'; }
  function choose(index) {
    var s=HSBATTLE.arenaState(); if(s.mode!=='sandbox'||s.own)return;
    var page=0, query='', pool=SP.concat(EXTRA_SP), d=modal(s.training?'选择训练精灵':index>=0?'更换精灵':'添加精灵', '<div class="arena-picker"><label class="arena-search">搜索精灵<input type="search" data-arena-search placeholder="输入名称" autocomplete="off"></label><div class="arena-picker-grid"></div><div data-picker-pages></div><p class="arena-panel-message" role="status"></p></div>', null, 'choose');
    function draw() {
      var list=pool.filter(function(m){return !query||m.name.indexOf(query)>=0||(m.evo||[]).some(function(e){return (e.n||'').indexOf(query)>=0;});}), pages=Math.max(1,Math.ceil(list.length/6)); page=Math.max(0,Math.min(page,pages-1));
      d.querySelector('.arena-picker-grid').innerHTML=list.slice(page*6,page*6+6).map(function(m){var used=!s.training&&s.bag.indexOf(m.id)>=0&&s.bag[index]!==m.id;return '<button type="button" class="arena-pick-mon" data-arena-choose="'+m.id+'"'+(used?' disabled':'')+'><img src="'+SPRITES[m.id]+'" alt=""><b>'+esc(m.name)+'</b><small>'+esc(m.types.join(' / '))+(used?' · 已出战':'')+'</small></button>';}).join('')||( '<p class="hint">没有找到这只精灵</p>' );
      d.querySelector('[data-picker-pages]').innerHTML=pager(page,pages,'data-picker-page');
    }
    d.addEventListener('input',function(e){if(e.target.matches('[data-arena-search]')){query=e.target.value.trim();page=0;draw();}});
    d.addEventListener('click',function(e){var p=e.target.closest('[data-picker-page]');if(p&&!p.disabled){page+=+p.dataset.pickerPage;draw();}var b=e.target.closest('[data-arena-choose]');if(b&&!b.disabled){var r=HSBATTLE.arenaEdit('select',b.dataset.arenaChoose,index);if(r.ok)skills(b.dataset.arenaChoose);else d.querySelector('.arena-panel-message').textContent=r.msg;}});
    draw();
  }
  // 与精灵背包「更换技能」保持同一套勾选列表：名称、属性、威力、PP、效果均直接显示。
  function skills(id, own) {
    var sp = SPMAP[id]; if (!sp) return;
    var d = modal(esc(own ? ACC.form(own).name : sp.name) + ' · 更换技能',
      '<div class="arena-skills"></div>', null, 'skills');
    function loadout() { return own ? ACC.battleMon(HSACC.acc(), own).moves.slice() : HSBATTLE.loadout(id); }
    function draw(message) {
      var body = d.querySelector('.arena-skills'), oldList = body.querySelector('.arena-skill-list');
      var scroll = oldList ? oldList.scrollTop : 0;
      var lo = loadout(), state = HSBATTLE.arenaState(), inBag = state.bag.indexOf(id);
      var list = own ? sp.moves.concat(sp.hidden).filter(function (n) { return lo.indexOf(n) >= 0; }) : sp.moves.concat(sp.hidden);
      var rows = list.map(function (n) {
        var m = M[n]; if (!m) return '';
        var on = lo.indexOf(n) >= 0;
        var meta = m.cat + (m.power ? ' · 威力' + m.power : '') + (m.pri ? ' · 先制+' + m.pri : '') + ' · PP' + m.pp;
        return '<label class="mrow' + (on ? ' on' : '') + (m.hidden ? ' hid' : '') + '">' +
          '<input type="checkbox" data-arena-amove="' + esc(n) + '"' + (on ? ' checked' : '') +
          (own ? ' disabled' : '') + ' aria-label="' + esc(n) + '，' + (on ? '卸下' : '装备') + '技能">' +
          '<span class="l1"><span class="mn">' + esc(m.name) + '</span>' + HSUI.tchip(m.type) +
          '<span class="mm">' + esc(meta) + '</span>' + (m.hidden ? '<span class="tag sc hidtag">隐藏技能</span>' : '') + '</span>' +
          '<span class="md">' + esc(m.d || '') + '</span></label>';
      }).join('');
      body.innerHTML = '<div class="arena-skill-intro"><div class="moves-head"><h4>出战技能 <span class="' +
        (lo.length === 4 ? 'blue' : 'red') + '">' + lo.length + '/4</span></h4></div>' +
        '<p class="hint">' + (own ? '自己的精灵 · LV' + own.lv + '，请到精灵背包更换技能。' :
        '直接勾选已学习技能的模拟配置，最多装备4个；更改自动保存。') + '</p></div>' +
        '<div class="arena-skill-list mlist">' + (rows || '<p class="hint">暂无可用技能</p>') + '</div>' +
        '<p class="arena-panel-message" role="status">' + esc(message || '') + '</p>' +
        '<div class="arena-mon-actions">' +
        (!own && inBag > 0 && !state.training ? '<button type="button" class="btn ghost" data-mon-lead>设为首发</button>' : '') +
        (!own && state.mode === 'sandbox' ? '<button type="button" class="btn ghost" data-mon-replace>' +
          (state.training ? '切换精灵' : '更换精灵') + '</button>' +
          (!state.training && inBag >= 0 ? '<button type="button" class="btn ghost" data-mon-remove>移出阵容</button>' : '') : '') +
        '<button type="button" class="btn primary" data-arena-close>完成</button></div>';
      body.querySelector('.arena-skill-list').scrollTop = scroll;
    }
    d.addEventListener('change', function (e) {
      var input = e.target.closest('[data-arena-amove]');
      if (!input || own) return;
      var result = HSBATTLE.arenaEdit('move', id, input.dataset.arenaAmove);
      draw(result.ok ? '' : result.msg);
    });
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-mon-lead]')) { HSBATTLE.arenaEdit('lead', id); draw('已设为首发'); }
      if (e.target.closest('[data-mon-remove]')) { HSBATTLE.arenaEdit('remove', id); if (active) active.close(); }
      if (e.target.closest('[data-mon-replace]')) choose(HSBATTLE.arenaState().bag.indexOf(id));
    });
    draw();
  }
  document.addEventListener('click',function(e){
    if(e.target.closest('#arena-home [data-map-review]'))HSACC.openMapReview();
    if(e.target.closest('[data-arena-home]'))back();
    if(e.target.closest('[data-arena-story-menu]'))storyMenu();
    var source=e.target.closest('[data-sandbox-source]');if(source)HSBATTLE.setSource(source.dataset.sandboxSource);
    if(e.target.closest('[data-arena-add]'))choose(-1);
    if(e.target.closest('[data-arena-training-mon]'))choose(-1);
    if(e.target.closest('[data-arena-training]'))panel('trainset','训练设置');
    if(e.target.closest('[data-arena-draft]'))panel('draft','选择本局阵容');
    if(e.target.closest('[data-pick]')&&active&&active.kind==='draft')active.close();
    if(e.target.closest('[data-arena-backpack]'))HSACC.go('bag');
    var own=e.target.closest('[data-arena-own]');if(own){var m=HSACC.acc().mons.find(function(m){return String(m.u)===own.dataset.arenaOwn;});if(m)skills(m.sid,m);}
    if(e.target.closest('[data-arena-rank-stats]'))weeklyStats();
    if(e.target.closest('[data-arena-rules]'))modal('S2 赛季规则与奖励',HSBATTLE.rankRules());
    if(e.target.closest('[data-arena-token]'))HSACC.openTokenShop();
  });
  // 公告由服务器记录已读，不与签到、续战或剧情弹窗叠加
  var noticeBusy = false, presented = {};
  function noticeKey() { return window.CLOUD && CLOUD.user() || HSACC.acc().created || 'local'; }
  function notice() {
    if (!window.HSACC || !HSACC.ready() || HSACC.acc().rankSeasonSeen === RANK_SEASON.id || noticeBusy || presented[noticeKey()] || HSACC.inBattle() || HSACC.resumePending() || document.visibilityState !== 'visible' || document.querySelector('.soc-dlg, #vn:not([hidden])')) return;
    noticeBusy = true; presented[noticeKey()] = true;
    modal('平衡排位 S2 赛季开启', '<p>全体玩家的段位与赛季战绩已重置为黑铁，S2 赛季现已开启</p><p>本赛季可使用目前全部' + RANK_ROSTER.length + '只有上色立绘的精灵</p><p>首次达到星耀段位可获得1张S2精灵兑换券</p><p>小月亮与凶骨暂时绝版，已获得的精灵和旧赛季称号保留</p><button type="button" class="btn primary" data-season-ack>知道了</button><p class="hint" data-season-error></p>');
    var d = document.getElementById('arena-details'), ack = d.querySelector('[data-season-ack]');
    ack.addEventListener('click', function () { ack.disabled = true; HSACC.seasonNoticeAck(function () { d.querySelector('[data-arena-close]').click(); noticeBusy = false; }, function (err) { ack.disabled = false; d.querySelector('[data-season-error]').textContent = err || '请重试'; }); });
    new MutationObserver(function (rs, ob) { if (!d.isConnected) { noticeBusy = false; ob.disconnect(); } }).observe(document.body, { childList:true });
  }
  setInterval(notice, 2500);
  new MutationObserver(function () { if (!$('battle').hidden && active) active.close(); }).observe($('battle'), { attributes:true, attributeFilter:['hidden'] });
  window.HSARENA = { open:open, home:back, cover:cover, refresh:refresh, current:function(){return current;}, sync:sync, skills:skills, renderLadder:renderLadder, loadLadder:loadLadder };
  refresh();
})();
