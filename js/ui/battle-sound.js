/* 每种属性有自己的音色。技能名决定同类动作的音高、时长与尾音。 */
var HSBATTLE_SOUND = (function () {
  'use strict';
  var TIMBRE = Object.assign(Object.create(null), {
    普通: { wave:'triangle', from:220, to:98, filter:'lowpass', air:[1300,360], ring:.5 },
    战斗: { wave:'triangle', from:170, to:60, filter:'bandpass', air:[1900,380], ring:1.55 },
    火: { wave:'sawtooth', from:160, to:80, filter:'bandpass', air:[3100,650], ring:2.4 },
    水: { wave:'sine', from:345, to:660, filter:'lowpass', air:[1550,270], ring:1.46 },
    草: { wave:'triangle', from:390, to:240, filter:'highpass', air:[1300,3900], ring:1.34 },
    电: { wave:'square', from:790, to:175, filter:'bandpass', air:[5600,1500], ring:1.78 },
    冰: { wave:'sine', from:1030, to:740, filter:'highpass', air:[3600,6100], ring:1.64 },
    机械: { wave:'square', from:360, to:185, filter:'bandpass', air:[3300,1400], ring:2.7 },
    超能: { wave:'triangle', from:510, to:860, filter:'bandpass', air:[340,1590], ring:1.51 },
    暗影: { wave:'sine', from:245, to:58, filter:'lowpass', air:[1020,150], ring:.67 },
    光: { wave:'sine', from:670, to:1080, filter:'highpass', air:[2900,5200], ring:1.52 },
    龙: { wave:'sawtooth', from:195, to:72, filter:'lowpass', air:[1900,450], ring:1.29 },
    飞行: { wave:'sine', from:520, to:182, filter:'bandpass', air:[550,3000], ring:1.2 },
    远古: { wave:'triangle', from:135, to:90, filter:'bandpass', air:[880,230], ring:2.18 },
    地面: { wave:'triangle', from:96, to:43, filter:'lowpass', air:[960,145], ring:1.38 }
  });
  var noiseBuffers = new WeakMap();
  function noiseBuffer(ctx) {
    if (!noiseBuffers.has(ctx)) {
      var buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = buffer.getChannelData(0), seed = 13499;
      for (var i = 0; i < data.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        data[i] = seed / 2147483648 - 1;
      }
      noiseBuffers.set(ctx, buffer);
    }
    return noiseBuffers.get(ctx);
  }
  function hash(name) {
    var code = 2166136261;
    for (var i = 0; i < name.length; i++) code = Math.imul(code ^ name.charCodeAt(i), 16777619);
    return code >>> 0;
  }
  function kit(ctx, out, pan, at) {
    var output = out;
    if (pan && ctx.createStereoPanner) {
      output = ctx.createStereoPanner();
      output.pan.value = pan;
      output.connect(out);
      var bus = output;
      // 每个动作的声音都在一秒内结束，之后释放这一动作的声像节点。
      setTimeout(function () { bus.disconnect(); }, 1200);
    }
    function envelope(input, source, start, duration, level) {
      var volume = ctx.createGain(), end = start + duration;
      volume.gain.setValueAtTime(.0001, start);
      volume.gain.exponentialRampToValueAtTime(level, start + Math.min(.025, duration * .2));
      volume.gain.exponentialRampToValueAtTime(.0001, end);
      input.connect(volume);
      volume.connect(output);
      source.onended = function () { source.disconnect(); if (input !== source) input.disconnect(); volume.disconnect(); };
    }
    return {
      tone: function (wave, from, to, dur, level, delay) {
        var src = ctx.createOscillator(), start = at + (delay || 0);
        src.type = wave;
        src.frequency.setValueAtTime(from, start);
        src.frequency.exponentialRampToValueAtTime(to, start + dur);
        envelope(src, src, start, dur, level);
        src.start(start);
        src.stop(start + dur);
      },
      noise: function (type, from, to, dur, level, delay) {
        var src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), start = at + (delay || 0);
        src.buffer = noiseBuffer(ctx);
        filter.type = type;
        filter.Q.value = .8;
        filter.frequency.setValueAtTime(from, start);
        filter.frequency.exponentialRampToValueAtTime(to, start + dur);
        src.connect(filter);
        envelope(filter, src, start, dur, level);
        src.start(start, (Math.round(from) % 97) / 200, dur);
      }
    };
  }
  // 短促的滑音叠一层细小泛音，形成电子弹跳声。
  function pulse(s, pitch, at, level) {
    s.tone('sine', pitch, pitch * .62, .087, level, at);
    s.tone('triangle', pitch * 1.52, pitch * .85, .061, level * .46, at + .016);
  }
  function use(s, f) {
    var name = typeof f.m === 'string' ? f.m.slice(0, 60) : '';
    var mv = Object.prototype.hasOwnProperty.call(M, name) ? M[name] : name === '挣扎' ? STRUGGLE : {};
    var type = typeof f.ty === 'string' ? f.ty : mv.type;
    var t = TIMBRE[type] || TIMBRE[mv.type] || TIMBRE.普通, sig = hash(name);
    var shift = Math.pow(2, (sig % 257 - 128) / 640), span = .88 + (sig >>> 9) % 97 / 400;
    var attack = mv.cat === '物攻', status = mv.cat === '变化', start = t.from * shift, end = t.to * shift;
    var bright = Math.max(410, t.from * 1.28) * shift;
    if (status) {
      var down = mv.tgtStage || mv.status;
      var notes = down ? [1.32, 1, .84] : [1, 1.26, 1.5];
      var startNote = Math.max(175, start);
      notes.forEach(function (ratio, i) {
        var hz = startNote * ratio;
        s.tone(t.wave === 'sine' ? 'sine' : 'triangle', hz * .94, hz, .20 * span, .113, i * .082 * span);
      });
      if (/盾|结界|招架/.test(name)) s.tone('triangle', startNote * .61, startNote * .61, .32, .073);
      s.noise(t.filter, t.air[0], t.air[1], .23 * span, .14);
      pulse(s, bright * (down ? 1.2 : 1.7), .218 * span, .095);
      return;
    }
    s.noise(t.filter, t.air[0], t.air[1], (attack ? .19 : .31) * span, attack ? .32 : .26);
    s.tone(t.wave, start, attack ? Math.min(end, start * .53) : end, (attack ? .15 : .26) * span, .145);
    s.tone('sine', start * t.ring, end * t.ring, .15 * span, .095, (attack ? .034 : .095) * span);
    pulse(s, bright, .025 * span, .103);
    if (!attack) s.tone('triangle', bright * .92, bright * 1.9, .145 * span, .078, .105 * span);
    if (mv.rhythm || /调弦|和弦|名手之道/.test(name)) {
      s.tone('sine', start * 2, start * 2, .22, .095, .06);
      s.tone('sine', start * 2.5, start * 2.5, .25, .085, .145);
    }
  }
  function hit(s, f) {
    if (!Number.isFinite(f.n) || f.n <= 0) return;
    var soft = !!f.kind || typeof f.lb === 'string' && /^(固伤|流血|烧伤|冻伤|溺水|中毒|寄生|凋零之蚀|碎震)$/.test(f.lb);
    s.tone('sine', f.c ? 185 : 119, soft ? 62 : 43, f.c ? .23 : .13, soft ? .084 : .224);
    s.noise(f.c ? 'bandpass' : 'lowpass', f.c ? 3400 : 1550, 390, f.c ? .17 : .10, soft ? .13 : .37);
    pulse(s, f.c ? 1360 : soft ? 650 : 960, 0, soft ? .063 : .105);
    if (f.c) pulse(s, 1620, .053, .112);
  }
  function bomb(s, f) {
    var deep = f.m === '爆燃炸弹';
    s.noise('highpass', 2400, 4200, .23, .11);
    pulse(s, deep ? 780 : 1050, .12, .09);
    s.tone('sine', deep ? 118 : 156, 37, .31, .26, .27);
    s.noise('lowpass', 4500, 235, .34, .58, .27);
    s.noise('bandpass', 4200, 1100, .13, .22, .39);
  }
  var actions = Object.assign(Object.create(null), {
    use: use, hit: hit, bomb: bomb,
    miss: function (s) { s.noise('bandpass', 760, 2500, .15, .20); pulse(s, 530, .04, .088); },
    heal: function (s) {
      [392, 523.25, 659.25].forEach(function (note, i) { s.tone('sine', note, note, .25, .116, i * .072); });
      pulse(s, 1320, .20, .083);
    }
  });
  return {
    play: function (ctx, out, event) {
      var action = event && typeof event.a === 'string' && actions[event.a];
      if (action) action(kit(ctx, out, event.i ? .16 : -.16, ctx.currentTime + .004), event);
    },
    supports: function (event) { return !!(event && typeof event.a === 'string' && actions[event.a]); }
  };
})();
