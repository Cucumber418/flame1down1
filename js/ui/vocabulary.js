/* 荆楚号 · 学院部背单词 */
(function () {
  'use strict';
  var V = VOCABULARY, A = HSACC, esc = HSUI.esc, active;
  var AUDIO_PREF = 'hs-vocabulary-autoplay';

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
  function example(w) {
    return '<div class="vocab-example"><div lang="en">' + esc(w[2]) + '</div><p>' + esc(w[3]) +
      '</p>' + button('example','听例句',null,'vocab-listen') + '</div>';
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
    var id = s.queue[s.index], disabled = s.busy ? ' disabled' : '', word = V.word(id);
    var state = s.result ? s.result.state : V.phase(A.acc(), id, Date.now());
    var round = '<div class="vocab-round"><span>' + (state === 'review' ? '到期复习' : state === 'test' ? '回忆练习' : s.revealed ? '刚才想起词义了吗？' : '先回想，再看释义') +
      '</span><span>本组已完成 ' + s.completed.size + ' / ' + s.total + '</span>' + button('word','听单词',null,'vocab-listen') + '</div>';
    s.dialog.querySelector('select').disabled = s.busy;
    if (!word) {
      var more = V.plan(A.acc(), s.group, Date.now()).length > 0;
      var detail = s.total ? '新掌握 ' + s.mastered + ' 个' + (s.total > s.completed.size ? '，还有 ' + (s.total - s.completed.size) + ' 个可继续巩固。' : '。') :
        '目前没有到期的词，复习时间到了再来看看。';
      s.exercise.innerHTML = '<div class="vocab-empty"><strong>' + (s.total ? '本组完成' : '这个范围已学完') + '</strong><p>' +
        detail + '</p>' + (more ? button('start','开始下一组',null,'primary') : '') + '</div>';
      if (focus) (s.exercise.querySelector('[data-vocab=start]') || s.dialog.querySelector('[data-vocab=close]')).focus();
      return;
    }
    if (state === 'recall') {
      var card = '<span class="vocab-word" lang="en">' + esc(word[0]) + '</span><span class="vocab-answer">' +
        (s.revealed ? esc(word[1]) : '查看释义') + '</span>';
      s.exercise.innerHTML = round + (s.revealed ? '<div class="vocab-card">' + card + '</div>' :
        button('reveal', card, ' aria-expanded="false"' + disabled, 'vocab-card')) +
        (s.revealed ? example(word) + '<div class="vocab-flash-actions">' + button('forgot','没想起来',disabled) + button('unsure','有点印象',disabled) +
          button('remembered','想起来了',disabled,'primary') + '</div>' : '');
      if (focus) s.exercise.querySelector('[data-vocab=' + (s.revealed ? 'unsure' : 'reveal') + ']').focus();
      return;
    }
    if (!s.choices.length) s.choices = choices(id);
    s.exercise.innerHTML = round + '<div class="vocab-word vocab-quiz-word" lang="en">' + esc(word[0]) + '</div><div class="vocab-options" aria-label="选择中文释义">' +
      s.choices.map(function (choice, j) {
        var highlight = s.result ? choice === id ? ' vocab-correct' : choice === s.result.choice ? ' vocab-wrong' : '' : '';
        return button('answer','<small>' + (j + 1) + '</small>' + esc(V.word(choice)[1]),
          ' data-choice="' + choice + '"' + (s.busy || s.result ? ' disabled' : ''), 'vocab-option' + highlight);
      }).join('') + '</div>' + (s.result ? example(word) + button('next','继续',null,'primary vocab-next') : '');
    if (focus) s.exercise.querySelector(s.result ? '[data-vocab=next]' : '[data-vocab=answer]').focus();
  }
  function start(s) {
    s.group = +s.dialog.querySelector('[name=group]').value;
    s.queue = V.plan(A.acc(), s.group, Date.now());
    s.total = s.queue.length;
    s.index = s.mastered = 0; s.mistakes = {}; s.completed = new Set();
    fresh(s); stats(s); notify(s); draw(s); speak(s,false);
  }
  function fresh(s) { s.revealed = false; s.result = null; s.choices = []; }
  function next(s) { s.index++; fresh(s); draw(s,true); speak(s,false); }
  function schedule(s, id, gap) {
    // 等隔过几张卡再重新回想，词量不足时在本组末尾练习。
    s.queue.splice(s.index + 1 + gap, 0, id);
  }
  function grade(s, args) {
    var id = s.queue[s.index], state = V.phase(A.acc(), id, Date.now());
    s.busy = true; notify(s,'正在保存…'); draw(s);
    args.id = id;
    A.vocabularyTx(args,function (result) {
      if (active !== s) return;
      s.busy = false; stats(s);
      if (args.mode === 'recall') {
        if (V.phase(A.acc(), id, Date.now()) === 'test') schedule(s, id, { forgot:1, unsure:2, remembered:3 }[args.grade]);
        else s.completed.add(id);
        notify(s); next(s);
        return;
      }
      if (result.unchanged) {
        if (V.phase(A.acc(), id, Date.now()) === 'recall') schedule(s, id, 1);
        else s.completed.add(id);
        notify(s,'已同步这个词的进度。'); next(s);
        return;
      }
      if (result.correct) {
        s.completed.add(id);
        if (result.firstMastery) s.mastered++;
      } else {
        s.mistakes[id] = (s.mistakes[id] || 0) + 1;
        if (s.mistakes[id] < 2) schedule(s, id, 2);
      }
      var message = result.correct ? (result.firstMastery ? '已掌握，一天后再复习。' : '答对了。') :
        (s.mistakes[id] < 2 ? '正确释义已标出，这个词稍后还会出现。' : '这个词会留到下一组继续巩固。');
      notify(s, message + (result.reward ? ' 经验 +' + result.reward.toLocaleString('zh-CN') + '，单词币 +' + result.coins : ''));
      s.result = { choice:args.choice, state:state }; draw(s,true); speak(s,true);
    },function (error) {
      if (active !== s) return;
      s.busy = false; draw(s,true);
      notify(s,error || '这次进度还没保存，请重试。');
    });
  }
  function act(s, el) {
    if (s.busy || el.disabled) return;
    var op = el.dataset.vocab;
    if (op === 'start') start(s);
    else if (op === 'word' || op === 'example') speak(s,op === 'example',true);
    else if (op === 'reveal' && !s.revealed) { s.revealed = true; draw(s,true); speak(s,true); }
    else if (s.revealed && ['remembered','unsure','forgot'].indexOf(op) >= 0) grade(s,{ mode:'recall', grade:op });
    else if (op === 'answer' && !s.result) grade(s,{ mode:'quiz', choice:+el.dataset.choice });
    else if (op === 'next' && s.result) { notify(s); next(s); }
  }
  function keydown(s, e) {
    if (e.target.matches('select')) return;
    if (!s.result && /^[1-4]$/.test(e.key)) {
      var choice = s.exercise.querySelectorAll('[data-vocab=answer]')[+e.key - 1];
      if (choice) { e.preventDefault(); act(s,choice); }
    }
  }
  function open(source) {
    if (active || !A.ready() || A.inBattle()) return;
    var dialog = document.createElement('dialog');
    dialog.className = 'soc-box vocab-dialog'; dialog.setAttribute('aria-labelledby','vocab-title');
    dialog.innerHTML = '<header class="vocab-head"><div><h2 id="vocab-title">背单词</h2><p>每掌握 ' + V.step + ' 个新单词，获得 ' +
      V.reward.toLocaleString('zh-CN') + ' 经验和 ' + V.coinReward + ' 个单词币。</p></div>' + button('close','关闭') + '</header>' +
      '<section class="vocab-summary" aria-label="背词进度"><div class="vocab-completed"><span>累计掌握</span><strong></strong></div>' +
      '<progress aria-label="累计掌握词数" max="' + V.words + '" value="0"></progress><div class="vocab-summary-details">' +
      '<p class="vocab-counts"></p><span>' + HSUI.itemIcon('vocabCoin') + '单词币 <strong class="vocab-coin-count"></strong></span></div></section>' +
      '<div class="vocab-controls"><label>词汇范围<select name="group"><option value="0">全部 ' + V.words + ' 词</option>' +
      [1,2,3,4,5].map(function (g) { return '<option value="' + g + '">' + ((g-1)*100+1) + '–' + g*100 + ' 词</option>'; }).join('') +
      '</select></label><label><input type="checkbox" name="autoplay" checked> 自动朗读</label></div>' +
      '<p class="vocab-feedback" role="status"></p><section class="vocab-exercise" aria-label="当前练习"></section>';
    var s = active = { dialog:dialog, summary:dialog.querySelector('.vocab-summary'), exercise:dialog.querySelector('.vocab-exercise'),
      notice:dialog.querySelector('.vocab-feedback'), busy:false, autoplay:true, voiceRequest:0 };
    try { s.autoplay = localStorage.getItem(AUDIO_PREF) !== 'off'; } catch (e) {}
    dialog.querySelector('[name=autoplay]').checked = s.autoplay;
    dialog.addEventListener('click',function (e) {
      var el = e.target.closest('[data-vocab]');
      if (!el) return;
      if (el.dataset.vocab === 'close') dialog.close(); else act(s,el);
    });
    dialog.addEventListener('change',function (e) {
      if (e.target.name === 'autoplay') {
        s.autoplay = e.target.checked;
        try { localStorage.setItem(AUDIO_PREF, s.autoplay ? 'on' : 'off'); } catch (error) {}
        if (s.autoplay) speak(s,s.revealed || !!s.result); else stopVoice(s);
      } else if (!s.busy) start(s);
    });
    dialog.addEventListener('keydown',function (e) { keydown(s,e); e.stopPropagation(); });
    dialog.addEventListener('close',function () {
      stopVoice(s); active = null; dialog.remove();
      if (window.HSAUDIO) HSAUDIO.hold(false);
      if (source.isConnected) source.focus({ preventScroll:true });
    });
    document.body.appendChild(dialog); dialog.showModal();
    if (window.HSAUDIO) HSAUDIO.hold(true);
    start(s);
  }
  document.addEventListener('visibilitychange',function () { if (document.hidden && active) stopVoice(active); });
  document.addEventListener('click',function (e) { var el = e.target.closest('[data-vocab-open]'); if (el) open(el); });
})();
