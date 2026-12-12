/* 荆楚号 · 学院部背单词 */
(function () {
  'use strict';
  var V = VOCABULARY, A = HSACC, esc = HSUI.esc, active;
  var AUDIO_PREF = 'hs-vocabulary-autoplay';
  var GROUP_PREF = 'hs-vocabulary-group:' + (window.CLOUD && CLOUD.user() || 'local');

  function button(action, label, attrs, cls) {
    return '<button type="button" class="btn' + (cls ? ' ' + cls : '') + '" data-vocab="' + action + '"' + (attrs || '') + '>' + label + '</button>';
  }
  function choices(id) {
    var candidates = V.shuffle(V.range(Math.ceil(id / 100)));
    var picks = [id], meanings = new Set([V.word(id)[1]]);
    for (var i = 0; i < candidates.length && picks.length < 4; i++) {
      var n = candidates[i], meaning = V.word(n)[1];
      if (meanings.has(meaning)) continue;
      meanings.add(meaning); picks.push(n);
    }
    return V.shuffle(picks);
  }
  function stats(s) {
    var a = A.acc(), p = V.progress(a, Date.now());
    s.summary.querySelector('strong').textContent = p.mastered + ' / ' + V.words;
    s.summary.querySelector('progress').value = p.mastered;
    s.summary.querySelector('.vocab-counts').textContent = '到期复习 ' + p.review + ' · 学习中 ' + p.learning + ' · 未学习 ' + p.unseen;
    s.summary.querySelector('.vocab-coin-count').textContent = ((a.items || {}).vocabCoin || 0).toLocaleString('zh-CN');
  }
  function notify(s, text) { s.notice.textContent = text || ''; }
  function tagButton(a, id, disabled) {
    var on = V.isMarked(a, id);
    return button('mark',on ? '★ 已标记' : '☆ 标记',' data-id="' + id + '" aria-pressed="' + on + '"' + disabled,'vocab-listen');
  }
  function example(w) {
    return '<div class="vocab-example"><div lang="en">' + esc(w[2]) + '</div><p>' + esc(w[3]) +
      '</p>' + button('example','<span class="vocab-example-caption">听例句</span><span class="vocab-example-icon" aria-hidden="true">🔊</span>',
        ' aria-label="听例句"','vocab-listen') + '</div>';
  }
  function pager() {
    return '<nav class="vocab-pager" aria-label="翻页"><button type="button" class="btn ghost" data-vocab-page="-1" aria-label="上一页">‹</button>' +
      '<span aria-live="polite"></span><button type="button" class="btn ghost" data-vocab-page="1" aria-label="下一页">›</button></nav>';
  }
  function showPage(nav, page, total) {
    nav.toggleAttribute('data-single', total <= 1);
    nav.querySelector('span').textContent = (page + 1) + ' / ' + total;
    nav.firstElementChild.disabled = page === 0;
    nav.lastElementChild.disabled = page + 1 >= total;
  }
  function showOrigin(s, id, opener) {
    var w = V.word(id), origin = w && VOCABULARY_ORIGINS[id - 1];
    if (!origin) return;
    var panel = document.createElement('dialog');
    panel.className = 'soc-box vocab-window vocab-origin-dialog';
    panel.setAttribute('aria-labelledby','vocab-origin-title');
    var source = origin[1] ? '<footer><a href="https://en.wiktionary.org/wiki/' + encodeURIComponent(w[0].replace(/ /g,'_')) +
      '?oldid=' + encodeURIComponent(origin[1]) + '#English" target="_blank" rel="noopener noreferrer">维基词典 · 条目与作者</a>' +
      '<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></footer>' : '';
    panel.innerHTML = '<header class="vocab-origin-head"><div><h2 id="vocab-origin-title">词源</h2><b lang="en">' + esc(w[0]) + '</b></div>' +
      '<button type="button" class="btn ghost" aria-label="关闭词源" data-origin-close>关闭</button></header>' +
      '<div class="vocab-origin-body"><div class="vocab-origin-page"><div class="vocab-origin-text"></div></div></div><div class="vocab-origin-bottom">' +
      (origin[2] ? '<div class="vocab-origin-actions" aria-label="词源语言"><button type="button" class="btn" data-origin="zh">中文说明</button>' +
        '<button type="button" class="btn" data-origin="en">英文词源资料</button></div>' : '') + pager() + source + '</div>';
    var page = 0, total = 1, text = panel.querySelector('.vocab-origin-text'), nav = panel.querySelector('.vocab-pager');
    function layout() {
      var width = text.getBoundingClientRect().width;
      if (!width) return;
      total = Math.max(1, Math.round(text.scrollWidth / width));
      page = Math.max(0, Math.min(page, total - 1));
      text.style.transform = 'translateX(' + (-100 * page) + '%)';
      showPage(nav,page,total);
    }
    function language(lang) {
      text.lang = lang === 'zh' ? 'zh-CN' : 'en';
      text.innerHTML = (lang === 'zh' ? [origin[0]] : origin[2]).map(function (part) { return '<p>' + esc(part) + '</p>'; }).join('');
      panel.querySelectorAll('[data-origin]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.origin === lang); });
      page = 0; layout();
    }
    panel.addEventListener('click',function (event) {
      var b = event.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-origin-close')) panel.close();
      else if (b.dataset.origin) language(b.dataset.origin);
      else if (b.dataset.vocabPage) { page += Number(b.dataset.vocabPage); layout(); }
    });
    var observer = new ResizeObserver(layout);
    panel.addEventListener('close',function () {
      observer.disconnect(); panel.remove(); if (opener.isConnected) opener.focus({ preventScroll:true });
    });
    s.dialog.appendChild(panel); panel.showModal();
    language('zh');
    observer.observe(text);
  }
  function drawTags(s, tags, focus) {
    var a = A.acc(), disabled = s.busy ? ' disabled' : '';
    s.exercise.innerHTML = tags.length ? '<div class="vocab-tag-view"><div class="vocab-tag-actions">' +
      button('practice','练习标记词',disabled,'primary') + pager() + '</div><ul class="vocab-tag-list"></ul></div>' :
      '<div class="vocab-empty"><strong>这个范围还没有标记词</strong><p>练习时点「☆ 标记」即可收藏。</p></div>';
    if (tags.length) {
      var list = s.exercise.querySelector('.vocab-tag-list'), style = getComputedStyle(list);
      var row = parseFloat(style.getPropertyValue('--vocab-tag-row')), gap = parseFloat(style.rowGap);
      var rows = Math.max(1, Math.floor((list.clientHeight + gap) / (row + gap)));
      var size = rows * Number(style.getPropertyValue('--vocab-tag-columns')), total = Math.ceil(tags.length / size);
      s.tagPage = Math.max(0, Math.min(s.tagPage, total - 1));
      var start = s.tagPage * size;
      list.innerHTML = tags.slice(start,start + size).map(function (tag) {
        var w = V.word(tag);
        return '<li><div><b lang="en">' + esc(w[0]) + '</b><small>' + esc(w[1]) + '</small></div>' +
          button('practice-one','练习',' data-id="' + tag + '"' + disabled,'vocab-listen') + tagButton(a,tag,disabled) + '</li>';
      }).join('');
      showPage(s.exercise.querySelector('.vocab-pager'),s.tagPage,total);
      if (s.busy) s.exercise.querySelectorAll('[data-vocab-page]').forEach(function (b) { b.disabled = true; });
    }
    if (focus) (s.exercise.querySelector('[data-vocab=practice]') || s.markTab).focus({ preventScroll:true });
  }
  function stopVoice(s) {
    s.voiceRequest++;
    if (s.clip) { s.clip.stop(); s.clip = null; }
    if (s.utterance) { window.speechSynthesis.cancel(); s.utterance = null; }
  }
  function loadPack(s, ctx, pack) {
    if (s.pack === pack) return s.buffer;
    var url = 'audio/vocabulary/' + pack + '.mp3';
    s.pack = pack;
    s.buffer = fetch(window.HSASSETS ? HSASSETS.url(url) : url).then(function (r) {
      if (!r.ok) throw Error('audio');
      return r.arrayBuffer();
    }).then(function (data) { return ctx.decodeAudioData(data); }).catch(function () {
      if (s.pack === pack) s.pack = null;
      return null;
    });
    return s.buffer;
  }
  function speak(s, sentence, manual) {
    stopVoice(s);
    var id = s.queue[s.index], w = V.word(id), audio = window.HSAUDIO, volume = audio ? audio.vol() : 1;
    if ((!manual && !s.autoplay) || !w || !volume || document.hidden) return;
    var request = s.voiceRequest, ctx = audio && audio.context();
    var loading = ctx && location.protocol !== 'file:' ? loadPack(s, ctx, Math.ceil(id / 25)) : Promise.resolve(null);
    loading.then(function (buffer) {
      if (active !== s || s.voiceRequest !== request || document.hidden) return;
      if (buffer && ctx.state === 'running') {
        var offset = sentence ? 2 : 0, source = ctx.createBufferSource(), gain = ctx.createGain();
        source.buffer = buffer; gain.gain.value = volume;
        source.connect(gain); gain.connect(ctx.destination);
        s.clip = source;
        source.onended = function () { source.disconnect(); gain.disconnect(); if (s.clip === source) s.clip = null; };
        source.start(0, w[4][offset] / 1000, w[4][offset + 1] / 1000);
      } else if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
        var utterance = new SpeechSynthesisUtterance(w[sentence ? 2 : 0]);
        utterance.lang = 'en-US'; utterance.volume = volume;
        s.utterance = utterance;
        utterance.onend = function () { if (s.utterance === utterance) s.utterance = null; };
        window.speechSynthesis.speak(utterance);
      }
    });
  }
  function draw(s, focus) {
    var a = A.acc(), id = s.queue[s.index], disabled = s.busy ? ' disabled' : '', word = V.word(id);
    var study = s.mode === 'study', review = s.mode === 'review', batch = study ? V.batchInfo(a) : null;
    s.dialog.querySelector('select').disabled = s.busy;
    var tags = V.marked(a, s.group);
    s.markTab.textContent = '标记词 ' + tags.length;
    s.markTab.setAttribute('aria-pressed', !study && !review);
    s.studyTab.setAttribute('aria-pressed', study);
    s.reviewTab.setAttribute('aria-pressed', review);
    s.markTab.disabled = s.studyTab.disabled = s.reviewTab.disabled = s.busy;
    if (s.mode === 'marked') {
      drawTags(s,tags,focus);
      return;
    }
    var state = s.result ? s.result.state : s.rated ? 'recall' : exercisePhase(s, id);
    var round = '<div class="vocab-round"><span>' + (state === 'review' ? '到期复习' : state === 'waiting' ? '标记词复习' : state === 'test' ? '回忆练习' : s.revealed && !s.rated ? '刚才想起词义了吗？' : '先回想，再看释义') +
      '</span><span>本组已完成 ' + (batch ? batch.done : s.completed.size) + ' / ' + (study ? V.step : s.total) + '</span><div>' + tagButton(a,id,disabled) +
      button('word','听单词',disabled,'vocab-listen') + button('origin','词源',disabled,'vocab-listen') + '</div></div>';
    if (!word) {
      var title, detail, action = '';
      if (s.busy) { title = '正在读取词组…'; detail = ''; }
      else if (study) {
        var done = V.progress(a, Date.now()).mastered >= V.words;
        title = batch && !batch.left.length ? '本组完成' : done ? '全部词汇已掌握' : '继续本组学习';
        detail = batch && !batch.left.length ? '已获得 ' + V.reward.toLocaleString('zh-CN') + ' 经验和 ' + V.coinReward + ' 个单词币。' : '';
        if (!done) action = button('start',batch && !batch.left.length ? '开始下一组' : '继续学习',null,'primary');
      } else {
        title = s.total && s.completed.size === s.total ? '本组完成' : review ? '到期复习' : '标记词练习';
        detail = s.total ? '已完成 ' + s.completed.size + ' / ' + s.total + ' 个。' : '这个范围目前没有到期的词。';
        action = review ? button('review','查看待复习词',null,'primary') : button('marked','返回标记词',null,'primary');
      }
      s.exercise.innerHTML = '<div class="vocab-empty"><strong>' + title + '</strong>' + (detail ? '<p>' + detail + '</p>' : '') + action + '</div>';
      if (focus) (s.exercise.querySelector('.btn') || s.dialog.querySelector('[data-vocab=close]')).focus();
      return;
    }
    if (state === 'recall') {
      var card = '<span class="vocab-word" lang="en">' + esc(word[0]) + '</span><span class="vocab-answer">' +
        (s.revealed ? esc(word[1]) : '查看释义') + '</span>';
      s.exercise.innerHTML = round + '<div class="vocab-practice"><div class="vocab-prompt">' +
        (s.revealed ? '<div class="vocab-card">' + card + '</div>' : button('reveal',card,' aria-expanded="false"' + disabled,'vocab-card')) +
        (s.revealed ? example(word) : '') + '</div>' +
        (s.revealed ? '<div class="vocab-reply">' + (s.rated ? button('next','继续',null,'primary vocab-next') :
          '<div class="vocab-flash-actions">' + button('forgot','没想起来',disabled) + button('unsure','有点印象',disabled) +
          button('remembered','想起来了',disabled,'primary') + '</div>') + '</div>' : '') + '</div>';
      if (focus) s.exercise.querySelector('[data-vocab=' + (s.rated ? 'next' : s.revealed ? 'unsure' : 'reveal') + ']').focus();
      return;
    }
    if (!s.choices.length) s.choices = choices(id);
    s.exercise.innerHTML = round + '<div class="vocab-practice"><div class="vocab-prompt"><div class="vocab-quiz-word"><span class="vocab-word" lang="en">' + esc(word[0]) + '</span></div>' +
      (s.result ? example(word) : '') + '</div><div class="vocab-reply"><div class="vocab-options" aria-label="选择中文释义">' +
      s.choices.map(function (choice, j) {
        var highlight = s.result ? choice === id ? ' vocab-correct' : choice === s.result.choice ? ' vocab-wrong' : '' : '';
        return button('answer','<small>' + (j + 1) + '</small>' + esc(V.word(choice)[1]),
          ' data-choice="' + choice + '"' + (s.busy || s.result ? ' disabled' : ''), 'vocab-option' + highlight);
      }).join('') + '</div>' + (s.result ? button('next','继续',null,'primary vocab-next') : '') + '</div></div>';
    if (focus) s.exercise.querySelector(s.result ? '[data-vocab=next]' : '[data-vocab=answer]').focus();
  }
  function exercisePhase(s, id) {
    var a = A.acc(), phase = V.phase(a, id, Date.now());
    return s.mode === 'practice' && (!V.mastered(a, id) || phase === 'waiting') ? 'waiting' : phase;
  }
  function syncStudy(s) {
    var b = V.batchInfo(A.acc());
    s.queue = b ? b.left : [];
    s.index = 0;
  }
  function start(s, id, advance) {
    var group = +s.dialog.querySelector('[name=group]').value;
    if (group !== s.group) s.tagPage = 0;
    s.group = group;
    s.queue = id ? [id] : s.mode === 'review' ? V.review(A.acc(), s.group, Date.now()) :
      s.mode === 'practice' ? V.plan(A.acc(), s.group, Date.now(), null, true) : [];
    s.total = s.queue.length;
    s.index = 0; s.mistakes = {}; s.completed = new Set();
    if (s.mode === 'study') {
      s.busy = true;
      fresh(s); stats(s); notify(s); draw(s);
      A.vocabularyTx({ mode:'start', group:s.group, next:!!advance }, function () {
        if (active !== s) return;
        s.busy = false; syncStudy(s); stats(s); draw(s); speak(s,false);
      }, function (error) {
        if (active !== s) return;
        s.busy = false; notify(s,error || '这次进度还没同步，请重试。'); draw(s);
      });
      return;
    }
    fresh(s); stats(s); notify(s); draw(s); speak(s,false);
  }
  function fresh(s) { s.revealed = false; s.rated = false; s.result = null; s.choices = []; }
  function next(s) {
    if (s.mode === 'study') syncStudy(s); else s.index++;
    fresh(s); draw(s,true); speak(s,false);
  }
  function schedule(s, id, gap) {
    // 等隔过几张卡再重新回想，词量不足时在本组末尾练习。
    s.queue.splice(s.index + 1 + gap, 0, id);
  }
  function grade(s, args) {
    var id = s.queue[s.index], state = exercisePhase(s, id), study = s.mode === 'study';
    if (args.mode === 'quiz') { args.step = V.answers(A.acc(), id); args.practice = s.mode === 'practice'; }
    if (study) args.batch = V.batchInfo(A.acc()).base;
    s.busy = true; notify(s,'正在保存…'); draw(s);
    args.id = id;
    A.vocabularyTx(args,function (result) {
      if (active !== s) return;
      s.busy = false; stats(s);
      if (args.mode === 'recall') {
        if (study && result.unchanged) { notify(s,'已同步这个词的进度。'); next(s); return; }
        if (!study) {
          if (V.phase(A.acc(), id, Date.now()) === 'test') schedule(s, id, { forgot:1, unsure:2, remembered:3 }[args.grade]);
          else s.completed.add(id);
        }
        s.rated = true;
        notify(s,result.remaining > 1 ? '这个词还要答对 ' + result.remaining + ' 次。' : '已记录。'); draw(s,true);
        return;
      }
      if (result.unchanged) {
        var current = V.phase(A.acc(), id, Date.now());
        if (!study) {
          if (current === 'recall' || current === 'test') schedule(s, id, 1);
          else s.completed.add(id);
        }
        notify(s,'已同步这个词的进度。'); next(s);
        return;
      }
      if (result.correct) {
        if (result.remaining) { if (!study) schedule(s, id, 2); }
        else if (!study) s.completed.add(id);
      } else {
        s.mistakes[id] = (s.mistakes[id] || 0) + 1;
        if (!study && s.mistakes[id] < 2) schedule(s, id, 2);
      }
      var message = result.correct ? (result.remaining ? '答对了，还需答对 ' + result.remaining + ' 次。' :
        result.firstMastery ? '已掌握，一天后再复习。' : '答对了。') :
        (study || s.mistakes[id] < 2 ? '正确释义已标出，这个词稍后还会出现。' : '可以再次练习这个词。');
      notify(s,message);
      if (result.reward) {
        A.rewardShown();
        s.notice.insertAdjacentHTML('beforeend', ' <span>经验 +' + result.reward.toLocaleString('zh-CN') + '</span> <span>单词币 +' + result.coins + '</span>');
        HSREWARD.reveal(s.notice, 'span');
      }
      s.result = { choice:args.choice, state:state }; draw(s,true); speak(s,true);
    },function (error) {
      if (active !== s) return;
      s.busy = false; draw(s,true);
      notify(s,error || '这次进度还没保存，请重试。');
    });
  }
  function mark(s, id) {
    s.busy = true; draw(s);
    function done(error) {
      if (active !== s) return;
      s.busy = false; draw(s);
      if (error) notify(s,error);
      var tag = s.exercise.querySelector('[data-vocab=mark][data-id="' + id + '"]');
      (tag || s.exercise.querySelector('[data-vocab=practice]') || s.markTab).focus({ preventScroll:true });
    }
    A.vocabularyTx({ mode:'mark', id:id, marked:!V.isMarked(A.acc(), id) },function () { done(); },done);
  }
  function act(s, el) {
    if (s.busy || el.disabled) return;
    var op = el.dataset.vocab;
    if (['start','study','review','marked','practice'].indexOf(op) >= 0) { s.mode = op === 'start' ? 'study' : op; start(s,null,op === 'start'); }
    else if (op === 'practice-one') { s.mode = 'practice'; start(s,+el.dataset.id); }
    else if (op === 'mark') mark(s,+el.dataset.id);
    else if (op === 'word' || op === 'example') speak(s,op === 'example',true);
    else if (op === 'origin') showOrigin(s,s.queue[s.index],el);
    else if (op === 'reveal' && !s.revealed) { s.revealed = true; draw(s,true); speak(s,true); }
    else if (s.revealed && ['remembered','unsure','forgot'].indexOf(op) >= 0) grade(s,{ mode:'recall', grade:op });
    else if (op === 'answer' && !s.result) grade(s,{ mode:'quiz', choice:+el.dataset.choice });
    else if (op === 'next' && (s.result || s.rated)) { notify(s); next(s); }
  }
  function keydown(s, e) {
    if (e.target.matches('select') || e.target.closest('.vocab-origin-dialog')) return;
    if (!s.result && /^[1-4]$/.test(e.key)) {
      var choice = s.exercise.querySelectorAll('[data-vocab=answer]')[+e.key - 1];
      if (choice) { e.preventDefault(); act(s,choice); }
    }
  }
  function open(source) {
    if (active || !A.ready() || A.inBattle()) return;
    var dialog = document.createElement('dialog');
    dialog.className = 'soc-box vocab-window vocab-dialog'; dialog.setAttribute('aria-labelledby','vocab-title');
    dialog.innerHTML = '<header class="vocab-head"><div><h2 id="vocab-title">背单词</h2><p>每掌握 ' + V.step + ' 个新词 · ' +
      V.reward.toLocaleString('zh-CN') + ' 经验 + ' + V.coinReward + ' 单词币</p></div>' + button('close','关闭') + '</header>' +
      '<div class="vocab-sidebar"><section class="vocab-summary" aria-label="背词进度"><div class="vocab-completed"><span>累计掌握</span><strong></strong></div>' +
      '<progress aria-label="累计掌握词数" max="' + V.words + '" value="0"></progress><div class="vocab-summary-details">' +
      '<p class="vocab-counts"></p><span>' + HSUI.itemIcon('vocabCoin') + '单词币 <strong class="vocab-coin-count"></strong></span></div></section>' +
      '<div class="vocab-controls"><label>词汇范围<select name="group"><option value="0">全部 ' + V.words + ' 词</option>' +
      [1,2,3,4,5].map(function (g) { return '<option value="' + g + '">' + ((g-1)*100+1) + '–' + g*100 + ' 词</option>'; }).join('') +
      '</select></label><label><input type="checkbox" name="autoplay" checked> 自动朗读</label></div>' +
      '<nav class="vocab-tabs" aria-label="学习方式">' + button('study','学习') + button('review','到期复习') + button('marked','标记词') + '</nav></div>' +
      '<div class="vocab-workspace"><section class="vocab-exercise" aria-label="当前练习"></section><p class="vocab-feedback" role="status"></p></div>';
    var s = active = { dialog:dialog, summary:dialog.querySelector('.vocab-summary'), exercise:dialog.querySelector('.vocab-exercise'),
      notice:dialog.querySelector('.vocab-feedback'), markTab:dialog.querySelector('[data-vocab=marked]'),
      studyTab:dialog.querySelector('[data-vocab=study]'), reviewTab:dialog.querySelector('[data-vocab=review]'), mode:'study', busy:false, autoplay:true, voiceRequest:0, tagPage:0 };
    try {
      s.autoplay = localStorage.getItem(AUDIO_PREF) !== 'off';
      var b = V.batchInfo(A.acc());
      dialog.querySelector('[name=group]').value = String(localStorage.getItem(GROUP_PREF) || b && b.group || 0);
    } catch (e) {}
    dialog.querySelector('[name=autoplay]').checked = s.autoplay;
    dialog.addEventListener('click',function (e) {
      if (e.target.closest('.vocab-origin-dialog')) return;
      var page = e.target.closest('[data-vocab-page]');
      if (page && s.mode === 'marked' && !s.busy) {
        s.tagPage += Number(page.dataset.vocabPage); draw(s);
        var nav = s.exercise.querySelector('.vocab-pager');
        (nav.querySelector('[data-vocab-page="' + page.dataset.vocabPage + '"]:enabled') || nav.querySelector('button:enabled')).focus({ preventScroll:true });
        return;
      }
      var el = e.target.closest('[data-vocab]');
      if (!el) return;
      if (el.dataset.vocab === 'close') dialog.close(); else act(s,el);
    });
    dialog.addEventListener('change',function (e) {
      if (e.target.name === 'autoplay') {
        s.autoplay = e.target.checked;
        try { localStorage.setItem(AUDIO_PREF, s.autoplay ? 'on' : 'off'); } catch (error) {}
        if (s.autoplay) speak(s,s.revealed || !!s.result); else stopVoice(s);
      } else if (!s.busy && e.target.name === 'group') {
        try { localStorage.setItem(GROUP_PREF,e.target.value); } catch (error) {}
        if (s.mode === 'study' && V.batchInfo(A.acc())) notify(s,'选定范围从下一组开始生效。');
        else start(s);
      }
    });
    dialog.addEventListener('keydown',function (e) { keydown(s,e); e.stopPropagation(); });
    var observer = new ResizeObserver(function () { if (active === s && s.mode === 'marked') draw(s); });
    dialog.addEventListener('close',function () {
      observer.disconnect(); stopVoice(s); active = null; dialog.remove();
      if (window.HSAUDIO) HSAUDIO.hold(false);
      if (source.isConnected) source.focus({ preventScroll:true });
    });
    document.body.appendChild(dialog); dialog.showModal();
    observer.observe(s.exercise);
    if (window.HSAUDIO) HSAUDIO.hold(true);
    start(s);
  }
  document.addEventListener('visibilitychange',function () { if (document.hidden && active) stopVoice(active); });
  document.addEventListener('click',function (e) { var el = e.target.closest('[data-vocab-open]'); if (el) open(el); });
})();
