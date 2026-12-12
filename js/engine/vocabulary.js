/* 学院部背词：先回想，再作答；掌握后的复习间隔逐步拉长。 */
var VOCABULARY = (function () {
  'use strict';
  var WORDS = VOCABULARY_WORDS, STEP = 10, REWARD = 10000, COIN_REWARD = 10, BATCH = 10;
  var DAY = 86400000, INTERVALS = [1, 3, 7, 15, 30];
  var REQUIRED = { remembered:1, unsure:2, forgot:3 };

  function word(id) { return Number.isInteger(id) && id >= 1 && id <= WORDS.length ? WORDS[id - 1] : null; }
  function record(a, id) { return a.vocabulary && a.vocabulary[id]; }
  function phase(entry, now) {
    if (!entry || !entry.stage) return 'recall';
    if (entry.stage === 1) return 'test';
    return entry.due <= now ? 'review' : 'waiting';
  }
  function range(group) {
    var ids = [], first = group ? (group - 1) * 100 + 1 : 1, last = group ? Math.min(group * 100, WORDS.length) : WORDS.length;
    for (var id = first; id <= last; id++) ids.push(id);
    return ids;
  }
  function progress(a, now) {
    var counts = { mastered:0, learning:0, review:0, unseen:0 };
    range(0).forEach(function (id) {
      var entry = record(a, id);
      if (!entry || entry.stage == null) counts.unseen++;
      else {
        if (entry.mastered) counts.mastered++;
        var state = phase(entry, now);
        if (state === 'review') counts.review++;
        if (state === 'recall' || state === 'test') counts.learning++;
      }
    });
    return counts;
  }
  function shuffle(ids, rand) {
    rand = rand || Math.random;
    for (var i = ids.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1)), swap = ids[i];
      ids[i] = ids[j]; ids[j] = swap;
    }
    return ids;
  }
  function marked(a, group) {
    return range(group).filter(function (id) { return !!(record(a, id) || {}).marked; });
  }
  function plan(a, group, now, rand, onlyMarked) {
    var review = [], learning = [], unseen = [], extra = [];
    range(group).forEach(function (id) {
      var entry = record(a, id);
      if (onlyMarked && !(entry && entry.marked)) return;
      if (!entry || entry.stage == null) unseen.push(id);
      else switch (phase(entry, now)) {
        case 'review': review.push(id); break;
        case 'recall':
        case 'test': learning.push(id); break;
        case 'waiting': if (onlyMarked) extra.push(id); break;
      }
    });
    return shuffle(review, rand).concat(shuffle(learning, rand), shuffle(unseen, rand), shuffle(extra, rand)).slice(0, BATCH);
  }
  function batch(a) { return a.vocabulary && a.vocabulary.batch || null; }
  function mastered(a, id) { return !!(record(a, id) || {}).mastered; }
  function batchInfo(a) {
    var b = batch(a);
    if (!b) return null;
    var left = b.queue.filter(function (id) { return !mastered(a, id); });
    return { base:b.base, group:b.group, left:left, done:STEP - left.length };
  }
  function startBatch(a, args, ctx) {
    var old = batchInfo(a), n = progress(a, ctx.now).mastered;
    if ((old && (old.left.length || !args.next)) || n === WORDS.length) return { ok:true };
    var group = Number.isInteger(args.group) && args.group >= 1 && args.group <= Math.ceil(WORDS.length / 100) ? args.group : 0;
    var core = range(group), outside = group ? range(0).filter(function (id) { return core.indexOf(id) < 0; }) : [];
    function candidates(ids) {
      var learning = [], unseen = [];
      ids.forEach(function (id) {
        var entry = record(a, id) || {};
        if (!entry.mastered) (entry.stage == null ? unseen : learning).push(id);
      });
      return shuffle(learning, ctx.rand).concat(shuffle(unseen, ctx.rand));
    }
    var queue = candidates(core).concat(candidates(outside)).slice(0, STEP - n % STEP);
    if (!a.vocabulary) a.vocabulary = {};
    a.vocabulary.batch = { base:n, group:group, queue:queue };
    return { ok:true };
  }

  TX.add('vocabulary', function (a, args, ctx) {
    if (!a.introDone || !STY.done(a, 'board')) return { ok:false, err:'登上荆楚号后可在学院部背单词。' };
    if (args.mode === 'start') return startBatch(a, args, ctx);
    var id = args.id;
    if (!word(id)) return { ok:false, err:'没有这条词汇。' };
    var current = record(a, id) || {}, state = phase(current, ctx.now), reward = 0, correct = false, remaining = 0;
    var mastered = !!current.mastered, entry;
    if (args.mode === 'mark' && typeof args.marked === 'boolean') {
      if (!a.vocabulary) a.vocabulary = {};
      entry = Object.assign({}, current);
      if (args.marked) entry.marked = true;
      else delete entry.marked;
      if (entry.stage == null && !entry.marked) delete a.vocabulary[id];
      else a.vocabulary[id] = entry;
      return { ok:true };
    }
    var group = batchInfo(a), tracked = group && args.batch === group.base;
    if (args.mode === 'quiz' && args.practice === true && word(args.choice) && (!mastered || state === 'waiting')) {
      return { ok:true, practice:true, correct:args.choice === id, reward:0, coins:0 };
    }
    if (args.batch != null && (!tracked || group.left[0] !== id)) return { ok:true, unchanged:true };
    if (group && !mastered && !tracked) return { ok:false, err:'请回到当前学习组继续掌握这个词。' };
    if (args.mode === 'recall' && Object.prototype.hasOwnProperty.call(REQUIRED, args.grade)) {
      if (state !== 'recall') return { ok:true, unchanged:true };
      entry = { stage:1, mastered:mastered, needed:Math.max(current.needed || 1, REQUIRED[args.grade]), right:current.right || 0 };
      remaining = entry.needed - entry.right;
    } else if (args.mode === 'quiz' && word(args.choice)) {
      if (state === 'waiting' || (state === 'recall' && current.stage != null)) return { ok:true, unchanged:true };
      if (state === 'recall') return { ok:false, err:'请先回想并查看这个词的释义。' };
      correct = args.choice === id;
      var needed = current.needed || 1;
      if (needed > 1 && args.step !== (current.right || 0)) return { ok:true, unchanged:true };
      if (correct) {
        var right = (current.right || 0) + 1;
        remaining = Math.max(0, needed - right);
        if (remaining) entry = { stage:1, mastered:mastered, needed:needed, right:right };
        else {
          var stage = Math.min(current.stage + 1, INTERVALS.length + 1);
          entry = { stage:stage, mastered:true, due:ctx.now + INTERVALS[stage - 2] * DAY };
          if (!mastered && (progress(a, ctx.now).mastered + 1) % STEP === 0) reward = REWARD;
        }
      } else entry = { stage:0, mastered:mastered, needed:Math.max(3, needed), right:0 };
    } else return { ok:false, err:'请作答后再继续。' };

    if (!a.vocabulary) a.vocabulary = {};
    if (current.marked) entry.marked = true;
    a.vocabulary[id] = entry;
    if (tracked) {
      var rest = group.left.slice(1);
      if (!entry.mastered) {
        var gap = args.mode === 'recall' ? { forgot:1, unsure:2, remembered:3 }[args.grade] : 2;
        rest.splice(gap, 0, id);
      }
      a.vocabulary.batch = { base:group.base, group:group.group, queue:rest };
    }
    var coins = reward ? COIN_REWARD : 0;
    if (reward) {
      a.exp = (Number(a.exp) || 0) + reward;
      ACC.addItems(a, { vocabCoin:coins });
    }
    return { ok:true, correct:correct, remaining:remaining, firstMastery:!!(correct && !remaining && !mastered), reward:reward, coins:coins };
  });
  return { words:WORDS.length, step:STEP, reward:REWARD, coinReward:COIN_REWARD, word:word, range:range, shuffle:shuffle, plan:plan, progress:progress, marked:marked,
    batchInfo:batchInfo, mastered:mastered, review:function (a, group, now) {
      return shuffle(range(group).filter(function (id) {
        var entry = record(a, id);
        return entry && entry.mastered && ['review','recall','test'].indexOf(phase(entry, now)) >= 0;
      })).slice(0, BATCH);
    },
    isMarked:function (a, id) { return !!(record(a, id) || {}).marked; },
    answers:function (a, id) { return (record(a, id) || {}).right || 0; },
    phase:function (a, id, now) { return phase(record(a, id), now); } };
})();
