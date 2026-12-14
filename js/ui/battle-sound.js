/* 招式、结算和界面提示音的合成。 */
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
      volume.gain.exponentialRampToValueAtTime(level, start + Math.min(.006, duration * .2));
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
  function skill(name) {
    if (typeof name !== 'string') return {};
    if (Object.prototype.hasOwnProperty.call(M, name)) return M[name];
    if (name === '挣扎') return STRUGGLE;
    return name === '月之亮面' ? LIGHTSIDE : {};
  }
  function voice(f, mv) {
    var t = TIMBRE[f.ty] || TIMBRE[mv.type] || TIMBRE.普通, sig = hash(typeof f.m === 'string' ? f.m.slice(0, 60) : '');
    var shift = Math.pow(2, (sig % 257 - 128) / 640);
    var force = (f.c ? 1.15 : 1) * (mv.hits ? .88 : mv.power >= 100 ? 1.09 : 1);
    return { t: t, hz: Math.max(175, t.from) * shift, span: .91 + (sig >>> 9) % 97 / 480, force: force };
  }
  // 每个声音从零延时开始。滑音、回响和泛音留在冲击之后。
  function chip(s, pitch, at, level) {
    s.tone('triangle', pitch, pitch * .44, .105, level, at);
    s.tone('sine', pitch * 1.65, pitch * .95, .09, level * .53, at + .014);
  }
  function slam(s, v) {
    s.noise('lowpass', 2400, 220, .16 * v.span, .53 * v.force);
    s.tone('sine', 105 + v.hz * .19, 43, .22 * v.span, .38 * v.force);
    s.tone('triangle', 370 + v.hz * .8, 118, .11 * v.span, .16 * v.force);
  }
  function slash(s, v) {
    s.noise('bandpass', 6350, 780, .14 * v.span, .51 * v.force);
    s.tone('triangle', 640, 105, .13, .22 * v.force);
    chip(s, v.hz * 2.5, .038, .13);
  }
  function metal(s, v) {
    s.noise('highpass', 2500, 5200, .13, .30 * v.force);
    s.tone('sine', 131, 53, .14, .26 * v.force);
    s.tone('triangle', v.hz * 3.2, v.hz * 2.9, .27 * v.span, .20 * v.force);
    s.tone('sine', v.hz * 5.1, v.hz * 4.6, .22, .13, .013);
  }
  function splash(s, v) {
    s.noise('bandpass', 2100, 510, .25 * v.span, .50 * v.force);
    s.tone('sine', 140, 50, .14, .25 * v.force);
    [1, 1.47, 1.14].forEach(function (r, i) { chip(s, v.hz * r * 2, i * .048, .17 - i * .03); });
  }
  function beam(s, v) {
    s.noise(v.t.filter, v.t.air[0], v.t.air[1], .23 * v.span, .34 * v.force);
    s.tone(v.t.wave, v.hz * 1.6, v.hz * v.t.to / v.t.from * .54, .335 * v.span, .24 * v.force);
    s.tone('sine', v.hz * v.t.ring, v.hz * 1.6, .21, .19 * v.force);
    chip(s, v.hz * 2.2, .089, .13);
  }
  function spark(s, v) {
    s.noise('highpass', 6700, 2110, .20 * v.span, .46 * v.force);
    s.tone('square', v.hz * 2.14, v.hz * .4, .103, .14 * v.force);
    chip(s, v.hz * 2.34, .043, .16);
    chip(s, v.hz * 1.38, .095, .11);
  }
  function crystal(s, v) {
    s.noise('highpass', 5100, 7600, .12, .39 * v.force);
    [1, 1.37, 1.76].forEach(function (r, i) {
      var note = Math.max(390, v.hz) * r;
      s.tone('sine', note * 2, note * 1.91, (.27 - i * .04) * v.span, .24 * v.force / (i + 1), i * .032);
    });
    s.tone('triangle', 230, 66, .16, .21 * v.force);
  }
  function blast(s, v) {
    s.noise('lowpass', 6600, 255, .33 * v.span, .62 * v.force);
    s.tone('sine', 124, 32, .36 * v.span, .41 * v.force);
    s.noise('bandpass', 4700, 970, .21, .30, .036);
    chip(s, v.hz * 2.8, .075, .14);
  }
  function chime(s, v, notes) {
    var root = Math.max(260, Math.min(780, v.hz));
    notes.forEach(function (r, i) {
      var hz = root * r;
      s.tone('triangle', hz * .87, hz, .20 * v.span, .21, i * .066 * v.span);
      s.tone('sine', hz * 2.02, hz * 2, .14, .11, i * .066 * v.span);
    });
  }
  function ward(s, v) {
    chime(s, v, [1, 1.5, 2]);
    s.noise('bandpass', 3600, 980, .19, .23);
    s.tone('sine', 205, 198, .32, .22);
  }
  function restore(s, v) {
    chime(s, v, [1, 1.25, 1.5, 2]);
    chip(s, Math.max(880, v.hz * 1.43), .24, .12);
  }
  function hex(s, v) {
    var root = Math.max(180, Math.min(720, v.hz));
    s.noise('bandpass', 2690, 490, .21, .27);
    [1.73, 1.18, .73].forEach(function (r, i) { chip(s, root * r, i * .066, .22 - i * .035); });
  }
  function rally(s, v) {
    chime(s, v, [1, 1.25, 1.67]);
    s.noise(v.t.filter, v.t.air[1], v.t.air[0], .25, .20);
  }
  function music(s, v) { chime(s, v, [1, 1.5, 1.25, 2]); }
  function resonance(s, v) {
    s.noise('bandpass', 4800, 390, .23 * v.span, .36 * v.force);
    music(s, v);
  }
  var PHYSICAL = [
    [/斩|刀|刃|爪|刺|切|剑|镰/, slash], [/爆破|爆炸|炸弹/, blast],
    [/蹄|踢|震|石|践踏|拳|撞|冲|锤|砸/, slam], [/水枪|喷射|触手/, splash]
  ];
  var SPECIAL = [
    [/爆|湮灭|炮|辐射|导弹|陨|爆发/, blast], [/电|雷|弧|磁/, spark], [/冰|雪|霜/, crystal],
    [/水|潮|浪|海|泡|雨|流/, splash], [/音律|清籁|音波|歌/, resonance]
  ];
  var STATUS = [
    [/调弦|和弦|名手之道|音律|音|歌/, music],
    [/盾|结界|招架|庇护|防御|屏障|坚甲|高地之王|伪装雪人/, ward],
    [/治疗|修复|维修|回复|涅槃|幻境|水域|吸水/, restore]
  ];
  function pick(pool, name, fallback) {
    var match = pool.find(function (entry) { return entry[0].test(name); });
    return match ? match[1] : fallback;
  }
  function status(s, f, mv) {
    var v = voice(f, mv);
    var effect = f.a === 'land' ? hex : mv.heal || mv.healLost || mv.selfCleanse ? restore : rally;
    pick(STATUS, f.m, effect)(s, v);
  }
  function isSelfStatus(f, mv) { return f.a === 'use' && mv.cat === '变化' && !targetsFoe(mv); }
  function isImpact(f) { return f.a === 'hit' && !f.bomb && Number.isFinite(f.n) && f.n > 0; }
  function hit(s, f, mv) {
    var v = voice(f, mv);
    if (mv.cat === '物攻') pick(PHYSICAL, f.m, f.ty === '机械' ? metal : f.ty === '水' ? splash : slam)(s, v);
    else if (mv.cat === '特攻') {
      var fallback = f.ty === '冰' ? crystal : f.ty === '电' ? spark : f.ty === '水' ? splash : mv.power >= 110 ? blast : beam;
      pick(SPECIAL, f.m, fallback)(s, v);
    } else {
      s.tone('sine', 154, 60, .12, f.kind ? .17 : .25);
      s.noise('bandpass', 1770, 430, .115, f.kind ? .25 : .37);
      chip(s, f.kind ? 660 : 960, 0, .10);
    }
    if (f.c) {
      s.tone('sine', 108, 40, .24, .20);
      chip(s, 1680, .036, .18);
    }
  }
  function supports(event) {
    return !!event && (isImpact(event) || event.a === 'guard' && !event.bomb || event.a === 'land' || event.a === 'bomb' || event.a === 'miss' || event.a === 'heal' || isSelfStatus(event, skill(event.m)));
  }
  var interfaceTones = {
    click: [['triangle', 990, 770, .046, .14]],
    select: [['triangle', 770, 970, .07, .16]],
    place: [['triangle', 460, 315, .07, .19]],
    item: [['sine', 380, 570, .09, .27], ['triangle', 740, 920, .125, .22, .065]],
    experience: [['triangle', 523, 523, .10, .24], ['triangle', 659, 659, .10, .22, .065], ['triangle', 880, 880, .155, .25, .13]],
    upgrade: [['triangle', 660, 760, .08, .20], ['sine', 990, 990, .14, .25, .063]]
  };
  return {
    control: function (ctx, out, kind) {
      var tones = interfaceTones[kind]; if (!Array.isArray(tones)) return;
      var sound = kit(ctx, out, 0, ctx.currentTime + .004);
      tones.forEach(function (tone) { sound.tone.apply(null, tone); });
    },
    reward: function (ctx, out, index) {
      // 早期音程明显，长列表逐渐缩小音程，保持每一声都比上一声高。
      var hz = 523.25 * Math.pow(2, 2 * index / (index + 14));
      var s = kit(ctx, out, 0, ctx.currentTime + .004);
      s.tone('triangle', hz, hz, .155, .27);
      s.tone('sine', hz * 2, hz * 2, .095, .12);
    },
    play: function (ctx, out, event) {
      if (!supports(event)) return;
      var mv = skill(event.m), s = kit(ctx, out, event.i ? .16 : -.16, ctx.currentTime + .004);
      if (event.a === 'hit') hit(s, event, mv);
      else if (event.a === 'guard') metal(s, voice(event, mv));
      else if (event.a === 'bomb') {
        var v = voice(event, mv);
        blast(s, v);
        s.noise('highpass', event.m === '爆燃炸弹' ? 2800 : 4900, 2200, .25, .23, .052);
      } else if (event.a === 'miss') {
        s.noise('bandpass', 980, 2900, .15, .45);
        chip(s, 760, 0, .32);
      } else if (event.a === 'heal') restore(s, voice(event, mv));
      else status(s, event, mv);
    },
    supports: supports
  };
})();
