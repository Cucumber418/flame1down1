/* 学院部背词：先回想，再作答；掌握后的复习间隔逐步拉长。 */
var VOCABULARY = (function () {
  'use strict';
  var WORDS = VOCABULARY_WORDS, STEP = 10, REWARD = 10000, BATCH = 10;
  var DAY = 86400000, INTERVALS = [1, 3, 7, 15, 30];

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
      if (!entry) counts.unseen++;
      else {
        if (entry.mastered) counts.mastered++;
        var state = phase(entry, now);
        if (state === 'review') counts.review++;
        if (state === 'recall' || state === 'test') counts.learning++;
      }
    });
    return counts;
  }
  function plan(a, group, now) {
    var review = [], learning = [], unseen = [];
    range(group).forEach(function (id) {
      var entry = record(a, id);
      if (!entry) unseen.push(id);
      else switch (phase(entry, now)) {
        case 'review': review.push(id); break;
        case 'recall':
        case 'test': learning.push(id); break;
      }
    });
    review.sort(function (x, y) { return record(a, x).due - record(a, y).due; });
    return review.concat(learning, unseen).slice(0, BATCH);
  }

  TX.add('vocabulary', function (a, args, ctx) {
    if (!a.introDone || !STY.done(a, 'board')) return { ok:false, err:'登上荆楚号后可在学院部背单词。' };
    var id = args.id;
    if (!word(id)) return { ok:false, err:'没有这条词汇。' };
    var current = record(a, id), state = phase(current, ctx.now), reward = 0, correct = false;
    var mastered = !!(current && current.mastered), entry;
    if (args.mode === 'recall' && ['remembered', 'unsure', 'forgot'].indexOf(args.grade) >= 0) {
      if (state === 'recall') entry = { stage:1, mastered:mastered };
      else return { ok:true, unchanged:true };
    } else if (args.mode === 'quiz' && word(args.choice)) {
      if (state === 'waiting' || (state === 'recall' && current)) return { ok:true, unchanged:true };
      if (state === 'recall') return { ok:false, err:'请先回想并查看这个词的释义。' };
      correct = args.choice === id;
      if (correct) {
        var stage = Math.min(current.stage + 1, INTERVALS.length + 1);
        entry = { stage:stage, mastered:true, due:ctx.now + INTERVALS[stage - 2] * DAY };
        if (!mastered && (progress(a, ctx.now).mastered + 1) % STEP === 0) reward = REWARD;
      } else entry = { stage:0, mastered:mastered };
    } else return { ok:false, err:'请作答后再继续。' };

    if (!a.vocabulary) a.vocabulary = {};
    a.vocabulary[id] = entry;
    if (reward) a.exp = (Number(a.exp) || 0) + reward;
    return { ok:true, correct:correct, firstMastery:!!(correct && !mastered), reward:reward };
  });
  return { words:WORDS.length, step:STEP, reward:REWARD, word:word, range:range, plan:plan, progress:progress,
    phase:function (a, id, now) { return phase(record(a, id), now); } };
})();
