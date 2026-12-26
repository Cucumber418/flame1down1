/* ==========================================================
 * 背景音乐与声音设置
 *
 * 大部分曲子约为 -16 LUFS，爱丁堡的风笛曲单独下调。
 * 界面音乐（不在对战时播放，由 game.js 按当前所在的界面决定，见 HSAUDIO.scene）：
 *   ui          一般界面：精灵背包、仓库、航行日志、社交、荆楚号等
 *   arena       竞技大厅：竞技对战页面（选精灵、匹配）
 *   earth       地球：地球上的剧情（含序章）
 *   flora       芙罗拉星界面：芙罗拉星主页、剧情、盐碱地、荒芜BOSS页（FloraBackground）
 *   floraGrass  芙罗拉星 · 草甸：草甸野外场景（Flora1）
 *   floraForest 芙罗拉星 · 丛林：丛林野外场景（Flora2）
 *   剧情专用（剧本行 bgm 字段，2026-10-17 第八段起）：grassTalk（GrassTalk）、memory（Memory）、saver（Saver）、
 *               disComScene（剧情里循环放的 dis-communication）、faceEnemyScene（剧情里循环放的 FaceTheEnemy）、silence（音乐停止）
 *   floraFallen 芙罗拉星 · 瘴气化：第八段结尾全星瘴气化之后，替换上面三首 flora/floraGrass/floraForest（flora3-TheGreatCover）
 * 茶室里放主人选的「茶室音乐」（大厅 = ui、地球 = earth、芙罗拉星 = flora），自己和来拜访的船员都听得到（见 game.js 的 HOME_BGM）。
 * 战斗音乐（对战开始时由 battle-ui.js 调用 HSAUDIO.play，对战结束后回到界面音乐）：
 *   normal      寻常：野外对战、剧情对战、茶室和朋友家的对战
 *   boss        BOSS战（简单难度）
 *   boss2       BOSS战（普通难度）
 *   boss3       BOSS战（困难难度和每周挑战）
 *   tigerFinal  泰戈尔困难最终形态：困难泰戈尔复活（东北的往事）之后切换成这首
 *   stage       关卡战斗：星球挑战的所有关卡
 *   pvp         竞技对战、切磋、精灵大乱斗
 *   faceEnemy   剧情遇敌（FaceTheEnemy）：2026-10-17 起不再在战斗里放；只在剧情对话里遇敌前后用（剧本行 bgm: 'faceEnemyScene'）
 *   disCommunication 瘴气化之后芙罗拉星的野外对战曲（dis-communication）：取代 normal，由 game.js 的 startWildBattle 按 o.corrupt 传入
 * 切歌时先淡出再淡入；界面音乐切回来时从上次停下的地方接着放。切到别的标签页会暂停。
 * 音乐、战斗音效、操作音效和音量设置保存在当前设备。
 * 对外：window.HSAUDIO.play(战斗曲目[, 播完后接的曲目]) / stop(淡出毫秒) / scene(界面曲目)
 * ========================================================== */
(function () {
  'use strict';
  var V = '?v=5';   // 2026-11-03：统一响度后换版本号，免得浏览器还用旧文件
  var TRACKS = {
    normal: 'audio/bgm_normal.mp3', boss: 'audio/bgm_boss.mp3', boss2: 'audio/bgm_boss2.mp3', boss3: 'audio/bgm_boss3.mp3', tigerFinal: 'audio/bgm_tiger_final.mp3',
    stage: 'audio/bgm_stage.mp3', pvp: 'audio/bgm_pvp.mp3', faceEnemy: 'audio/bgm_face_enemy.mp3', disCommunication: 'audio/bgm_dis_communication.mp3',
    christmasDay: 'audio/bgm_christmas_day.mp3', christmasEve: 'audio/bgm_christmas_eve.mp3',
    ui: 'audio/bgm_ui_hms.mp3', arena: 'audio/bgm_arena.mp3', earth: 'audio/bgm_earth.mp3',
    scotlandTheBrave: 'audio/bgm_scotland_the_brave.mp3', cityOfRome: 'audio/bgm_city_of_rome.mp3', sanctify: 'audio/bgm_sanctify.mp3',
    glory1: 'audio/bgm_glory_1.mp3', glory2: 'audio/bgm_glory_2.mp3', glory3: 'audio/bgm_glory_3.mp3',
    hotpotBeijing: 'audio/bgm_beijing.mp3', hotpotKing: 'audio/bgm_hotpot_king.mp3',
    flora: 'audio/bgm_flora.mp3', floraGrass: 'audio/bgm_flora_grass.mp3', floraForest: 'audio/bgm_flora_forest.mp3', floraFallen: 'audio/bgm_flora_fallen.mp3',
    ngc2237: 'audio/bgm_ngc2237.mp3',
    base: 'audio/bgm_base.mp3', garden:'audio/bgm_garden.mp3', summon: 'audio/bgm_summon.mp3',
    finalStar: 'audio/bgm_final_star.mp3', decision: 'audio/bgm_decision.mp3',   // 2026-10-31：FinalStar（第十二段开头）、Decision（主角下定决心的时候）
    beforeEnd: 'audio/bgm_before_end.mp3', spa: 'audio/bgm_spa.mp3', temple: 'audio/bgm_temple.mp3', kb: 'audio/bgm_kb.mp3', kbShallow: 'audio/bgm_kb_shallow.mp3', kbSurface: 'audio/bgm_kb_surface.mp3', kbDeep: 'audio/bgm_kb_deep.mp3', vitalVoyage: 'audio/bgm_vital_voyage.mp3', kbDeep2: 'audio/bgm_kb_deep2.mp3', kbDeep3: 'audio/bgm_kb_deep3.mp3',   // kb：坎伯兰星界面；kbShallow：坎伯兰星浅水区   // temple：坎伯兰星 · 古代神殿场景   // spa：温泉的默认音乐（2026-10-18）
    // 剧情里逐行切换的曲目（剧本行写 bgm: '键名'，见 game.js 的 sceneNowRaw）
    grassTalk: 'audio/bgm_grass_talk.mp3', memory: 'audio/bgm_memory.mp3', saver: 'audio/bgm_saver.mp3',
    disComScene: 'audio/bgm_dis_communication.mp3', faceEnemyScene: 'audio/bgm_face_enemy.mp3',
    // 2026-10-24 上传，用法之后再定：FloraLab、MingTraining 系列（MingTheme / MingBattle1、2 / MingFinalBattle1、2）、PompeiiCity
    floraLab: 'audio/bgm_flora_lab.mp3', mingTheme: 'audio/bgm_ming_theme.mp3', mingBattle1: 'audio/bgm_ming_battle1.mp3', mingBattle2: 'audio/bgm_ming_battle2.mp3',
    mingFinal1: 'audio/bgm_ming_final1.mp3', mingFinal2: 'audio/bgm_ming_final2.mp3', pompeiiCity: 'audio/bgm_pompeii_city2.mp3',
    pompeii: 'audio/bgm_pompeii.mp3', pompeiiField: 'audio/bgm_pompeii_field.mp3', warriorsCity: 'audio/bgm_warriors_city.mp3'   // 2026-11-03：庞贝星主界面、熔岩原、庞贝星标题画面
  };
  function trackSrc(k) { return TRACKS[k] + (k === 'scotlandTheBrave' ? '?v=6' : V); }
  // 曲名（2026-11-03 统一）：所有地方显示的曲名都从这里取（音乐鉴赏、基地音乐、温泉音乐、设置），统一格式：英文单词首字母大写、用空格分开，数字单独一节，不用连字符和下划线
  var NAMES = { christmasDay: 'Christmas Day', christmasEve: 'Christmas Eve', ui: 'HMS JC', uiOld: 'Lobby', base: 'Base', garden:'Garden', summon: 'Summon', arena: 'Arena', earth: 'Earth', faceEnemy: 'Face The Enemy', faceEnemyScene: 'Face The Enemy',
    scotlandTheBrave: 'Scotland the Brave', cityOfRome: 'City of Rome', sanctify: 'Sanctify',
    glory1: 'Glory 1', glory2: 'Glory 2', glory3: 'Glory 3',
    hotpotBeijing: 'Beijing', hotpotKing: 'Hotpot King',
    normal: 'Normal', stage: 'Stage', pvp: 'PVP', boss: 'Boss 1', boss2: 'Boss 2', boss3: 'Boss 3', tigerFinal: 'Northeast Past', ngc2237: 'NGC 2237',
    flora: 'Flora', floraGrass: 'Flora 1 Grassland', floraForest: 'Flora 2 Jungle', floraFallen: 'Flora 3 The Great Cover', floraLab: 'Flora Lab',
    grassTalk: 'Grass Talk', memory: 'Memory', saver: 'Saver', disCommunication: 'Dis Communication', disComScene: 'Dis Communication', beforeEnd: 'Before The End',
    spa: 'Spa', kb: 'Cumberland', kbSurface: 'Cumberland 1 Surface', kbShallow: 'Cumberland 2 Shallow', kbDeep: 'Cumberland 3 Deeps', kbDeep2: 'Cumberland 4 Deeps II', kbDeep3: 'Cumberland 5 Deeps III',
    temple: 'Temple', vitalVoyage: 'Vital Voyage', finalStar: 'Final Star', decision: 'Decision', pompeii: 'Pompeii', pompeiiField: 'Pompeii 1 Field', pompeiiCity: 'Pompeii 2 City', warriorsCity: "Warriors' City",
    mingTheme: 'Ming Theme', mingBattle1: 'Ming Battle 1', mingBattle2: 'Ming Battle 2', mingFinal1: 'Ming Final Battle 1', mingFinal2: 'Ming Final Battle 2' };
  function trackName(k) { return NAMES[k] || k; }
  window.HSTRACK = trackName;
  // silence：剧情里「音乐突然停止」，没有曲子
  var SCENES = { christmasDay: 1, christmasEve: 1, base: 1, summon: 1, finalStar: 1, decision: 1, vitalVoyage: 1, kbDeep: 1, kbDeep2: 1, kbDeep3: 1, floraLab: 1, pompeiiCity: 1, pompeii: 1, pompeiiField: 1, warriorsCity: 1, mingTheme: 1, kb: 1, kbShallow: 1, kbSurface: 1, temple: 1, spa: 1, ui: 1, arena: 1, earth: 1, flora: 1, floraGrass: 1, floraForest: 1, floraFallen: 1, grassTalk: 1, memory: 1, saver: 1, disComScene: 1, faceEnemyScene: 1, silence: 1 };
  var ONESHOT = { faceEnemy: 1 };
  SCENES.garden = 1;
  SCENES.scotlandTheBrave = SCENES.cityOfRome = SCENES.sanctify = 1;
  SCENES.glory1 = SCENES.glory2 = SCENES.glory3 = 1;
  SCENES.hotpotBeijing = SCENES.hotpotKing = 1;
  var FRESH = { disComScene: 1 };   // 每次开始放都从头放，不记上次停下的位置（剧情里的 dis-communication）   // 不循环；播完触发 chainNext 指定的下一首
  FRESH.hotpotBeijing = FRESH.hotpotKing = 1;
  var KEY = 'hs-sound-v1';
  var cfg = { music: true, ui: true, sfx: true, controls: true, vol: 60, uiOld: false, uiTrack: 'christmas' };
  var UI_NEW = 'audio/bgm_ui_hms.mp3', UI_OLD = 'audio/bgm_ui.mp3';
  try {
    var sv = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (sv) { cfg.music = sv.music !== false; cfg.ui = sv.ui !== false; cfg.sfx = sv.sfx !== false; cfg.controls = sv.controls !== false; if (sv.vol >= 0 && sv.vol <= 100) cfg.vol = sv.vol; cfg.uiOld = !!sv.uiOld; cfg.uiTrack = ['christmas','new','old'].indexOf(sv.uiTrack) >= 0 ? sv.uiTrack : 'christmas'; }
  } catch (e) {}
  TRACKS.ui = cfg.uiTrack === 'christmas' ? TRACKS.christmasDay : cfg.uiTrack === 'old' ? UI_OLD : UI_NEW;
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  var el = new Audio(); el.loop = true; el.preload = 'none';
  var ctx = null, gain = null, musicDuck = null, level = 0, fadeT = null, unlocked = false;
  var sfxInput = null, sfxGain = null, controlGain = null, lastSfx = -Infinity, lastControl = -Infinity;
  function connectSfx() {
    // 抬高较轻的音效，并为暴击、连击和音乐同时发声留出峰值空间。
    var curve = new Float32Array(2049);
    for (var i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * 3.2) * .78;
    sfxInput = ctx.createWaveShaper(); sfxInput.curve = curve; sfxInput.oversample = '2x';
    sfxGain = ctx.createGain();
    sfxInput.connect(sfxGain); sfxGain.connect(ctx.destination);
  }
  function updateEffectGains() {
    var volume = document.hidden ? 0 : cfg.vol / 100;
    if (sfxGain) sfxGain.gain.value = cfg.sfx ? volume : 0;
    if (controlGain) controlGain.gain.value = cfg.controls ? volume : 0;
    if ((!volume || (!cfg.sfx && !cfg.controls)) && musicDuck) {
      musicDuck.gain.cancelScheduledValues(ctx.currentTime);
      musicDuck.gain.setValueAtTime(1, ctx.currentTime);
    }
  }
  function battleFx(event) {
    if (!cfg.sfx || !cfg.vol || document.hidden || !sfxInput || ctx.state !== 'running' ||
        !window.HSBATTLE_SOUND || !HSBATTLE_SOUND.supports(event) || ctx.currentTime - lastSfx < .055) return;
    lastSfx = ctx.currentTime;
    duckMusic(lastSfx, .35, .145);
    HSBATTLE_SOUND.play(ctx, sfxInput, event);
  }
  function duckMusic(at, level, duration) {
    if (!musicDuck || !cur || el.paused) return;
    musicDuck.gain.cancelScheduledValues(at);
    musicDuck.gain.setTargetAtTime(level, at, .005);
    musicDuck.gain.setTargetAtTime(1, at + duration, .085);
  }
  function controlFx(kind) {
    if (!cfg.controls || !cfg.vol || document.hidden || !controlGain || ctx.state !== 'running' || !window.HSBATTLE_SOUND) return;
    var now = ctx.currentTime;
    if ((kind === 'click' || kind === 'select') && now - lastControl < .065) return;
    lastControl = now;
    HSBATTLE_SOUND.control(ctx, controlGain, kind);
  }
  function rewardFx(index, combat) {
    var output = combat ? sfxInput : controlGain;
    if (!(combat ? cfg.sfx : cfg.controls) || !cfg.vol || document.hidden || !output || ctx.state !== 'running' || !window.HSBATTLE_SOUND) return;
    duckMusic(ctx.currentTime, .43, .14);
    HSBATTLE_SOUND.reward(ctx, output, index);
  }
  var battle = null, scene = null, cur = null, pos = {}, switching;   // switching：正在淡出、准备换成的曲目（undefined 表示没有在换）
  var hotpotDeadline = 0, HOTPOT_FINAL = 30000, BEIJING_FADE = 2000;
  var chainNext = null;   // 当前是不循环的一次性曲目时，播完了要自动接上的下一首
  el.addEventListener('ended', function () {
    if (ONESHOT[cur] && chainNext) { var nx = chainNext; chainNext = null; play(nx); }
  });
  // 用 Web Audio 的增益来调音量（iPhone 上直接改 audio.volume 没有效果）
  // 有 Web Audio 时音量只由增益控制，播放器自身的音量固定为 1（否则页面刚打开时设的 0 会一直留着，导致完全没声音）
  function setLevel(v) {
    level = v;
    if (cur === 'hotpotBeijing' && hotpotDeadline) v *= beijingFade(hotpotDeadline);
    if (battle && cur === battle && cfg.sfx && sfxInput) v *= .76;
    if (gain) { gain.gain.value = v; if (el.volume !== 1) el.volume = 1; } else el.volume = Math.max(0, Math.min(1, v));
  }
  function allowed(k) { return !!k && (SCENES[k] ? cfg.ui : cfg.music); }
  var held = false;   // 音乐鉴赏试听时暂停背景音乐
  function target() { return !held && allowed(cur) ? cfg.vol / 100 : 0; }
  function hold(on) { on = !!on; if (held === on) return; held = on; if (on) fadeTo(0, 300, function () { if (held) el.pause(); }); else if (cur && unlocked && document.visibilityState !== 'hidden') { var p = el.play(); if (p) p.catch(function () {}); fadeTo(target(), 600); } }
  function fadeTo(to, ms, done) {
    clearInterval(fadeT);
    var from = level, t0 = Date.now();
    if (!ms) { setLevel(to); if (done) done(); return; }
    fadeT = setInterval(function () {
      var k = Math.min(1, (Date.now() - t0) / ms);
      setLevel(from + (to - from) * k);
      if (k >= 1) { clearInterval(fadeT); if (done) done(); }
    }, 40);
  }
  function beijingFade(deadline) { return Math.max(0, Math.min(1, (deadline - Date.now() - HOTPOT_FINAL) / BEIJING_FADE)); }
  function hotpotTrack() {
    var left = hotpotDeadline - Date.now();
    return left > HOTPOT_FINAL ? 'hotpotBeijing' : left > 0 ? 'hotpotKing' : null;
  }
  function seekHotpot(k) {
    if (!hotpotDeadline || k !== 'hotpotBeijing' && k !== 'hotpotKing' || !Number.isFinite(el.duration) || el.duration <= 0) return;
    var length = k === 'hotpotBeijing' ? HOTPOT.ROUND : HOTPOT_FINAL;
    var offset = Math.max(0, (length - (hotpotDeadline - Date.now())) / 1000);
    try { el.currentTime = k === 'hotpotBeijing' ? offset % el.duration : Math.min(offset, el.duration); } catch (e) {}
  }
  el.addEventListener('loadedmetadata', function () { seekHotpot(cur); });
  function want() { var k = battle || hotpotTrack() || scene; return k !== 'silence' && allowed(k) ? k : null; }
  function startTrack(k, fromStart) {
    cur = k;
    try { if (window.HSHEARD) window.HSHEARD(k === 'ui' ? (cfg.uiTrack === 'christmas' ? 'christmasDay' : cfg.uiTrack === 'old' ? 'uiOld' : 'ui') : k); } catch (e) {}   // 剧情回顾 · 音乐鉴赏：记下听过的曲子
    el.loop = !ONESHOT[k] && k !== 'hotpotKing';
    if (el.dataset.k !== k) { el.src = trackSrc(k); el.dataset.k = k; }
    if (k === 'hotpotBeijing' || k === 'hotpotKing') seekHotpot(k);
    else { try { el.currentTime = fromStart ? 0 : (pos[k] || 0); } catch (e) {} }
    setLevel(0);
    if (!unlocked || document.visibilityState === 'hidden') return;
    var p = el.play(); if (p) p.catch(function () {});
    fadeTo(target(), k === 'hotpotKing' ? 200 : fromStart ? 900 : 1200);
  }
  // 让正在放的曲子和「应该放的」一致：不一样就先淡出再换
  // 换的是同一首曲子（只是键名不同，比如剧情里的 disComScene 和战斗里的 disCommunication）：不重新开始，接着往下放
  function sameTrack(k) {
    if (!k || !cur || k === cur || TRACKS[k] !== TRACKS[cur] || el.paused) return false;
    cur = k; el.dataset.k = k; el.loop = !ONESHOT[k]; setLevel(level); return true;
  }
  function sync(fromStart, outMs) {
    var k = want();
    if (sameTrack(k)) return;
    if (k === cur && !fromStart) {
      if (k && unlocked && el.paused && document.visibilityState !== 'hidden') { var p = el.play(); if (p) p.catch(function () {}); fadeTo(target(), 600); }
      return;
    }
    if (switching === k && !fromStart) return;
    switching = k;
    var go = function () {
      switching = undefined;
      if (cur && !el.paused) pos[cur] = SCENES[cur] && !FRESH[cur] ? el.currentTime : 0;
      el.pause();
      if (want() !== k) { cur = null; sync(); return; }   // 淡出期间又换了界面
      if (k) startTrack(k, fromStart); else cur = null;
    };
    if (cur && !el.paused && level > 0.01) fadeTo(0, outMs == null ? 500 : outMs, go); else go();
  }
  // 浏览器要求用户点过页面之后才能出声：第一次点击时把播放器「解锁」
  function unlock() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try { ctx = new AC(); } catch (e) {}
        if (ctx) {
          try { connectSfx(); } catch (e) { sfxInput = sfxGain = null; }
          try { controlGain = ctx.createGain(); controlGain.connect(ctx.destination); } catch (e) { controlGain = null; }
          try {
            gain = ctx.createGain();
            musicDuck = ctx.createGain();
            ctx.createMediaElementSource(el).connect(gain);
            gain.connect(musicDuck); musicDuck.connect(ctx.destination);
            setLevel(level);
          } catch (e) { gain = musicDuck = null; }
          updateEffectGains();
        }
      }
    }
    if (ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted')) ctx.resume().catch(function () {});
    if (!unlocked) {
      unlocked = true;
      if (cur) startTrack(cur, false);
      else {   // 现在没有要放的曲子（比如关了音乐）：也在这次点击里静音播放一下，让 Safari 之后允许它出声
        if (!el.src) { el.src = TRACKS.ui + V; el.dataset.k = 'ui'; }
        setLevel(0); var p = el.play(); if (p) p.then(function () { if (!cur) el.pause(); }).catch(function () {});
        sync();
      }
    }
  }
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('pointerup', unlock, true);
  document.addEventListener('click', unlock, true);
  document.addEventListener('keydown', unlock, true);

  var controlSelector = 'button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], input:is([type="button"], [type="submit"], [type="checkbox"], [type="radio"])';
  document.addEventListener('click', function (e) {
    if (!e.isTrusted || e.button !== 0 || !cfg.controls) return;
    var control = e.target.closest(controlSelector);
    if (!control || control.closest(':disabled, [aria-disabled="true"], [inert], [data-no-control-sound]')) return;
    var kind = control.matches('[role="tab"], summary, input:is([type="checkbox"], [type="radio"])') ? 'select' : 'click';
    // 等控件自己的事件处理完，拖动后被取消的点击不播放。
    setTimeout(function () {
      if (!e.defaultPrevented || control.matches('a[href]')) controlFx(kind);
    }, 0);
  }, true);
  document.addEventListener('change', function (e) {
    if (e.isTrusted && e.target.matches('select, input[type="range"]:not(#snd-vol)')) controlFx('select');
  }, true);

  function play(kind, then) {
    if (!TRACKS[kind] || SCENES[kind]) kind = 'normal';
    battle = kind;
    chainNext = ONESHOT[kind] ? (then || 'normal') : null;
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    sync(true, 300);
  }
  function stop(ms) { battle = null; sync(false, ms == null ? 1200 : ms); }
  function setScene(k) { if (!SCENES[k]) k = 'ui'; if (scene === k) return; scene = k; if (!battle) sync(); }
  function setHotpot(deadline) {
    var previous = hotpotDeadline, t = Date.now();
    if (!previous && !deadline) return;
    hotpotDeadline = deadline > t ? deadline : 0;
    if (!hotpotDeadline && previous && cur === 'hotpotBeijing') level *= beijingFade(previous);
    var k = want();
    if (k !== cur) {
      var boundary = cur === 'hotpotBeijing' && k === 'hotpotKing' ||
        previous && !hotpotDeadline && (deadline || previous) <= t;
      sync(false, boundary ? 0 : undefined);
    } else if (cur === 'hotpotBeijing') setLevel(level);
  }
  document.addEventListener('visibilitychange', function () {
    updateEffectGains();
    if (document.visibilityState === 'hidden') { if (!el.paused) { if (cur && SCENES[cur]) pos[cur] = el.currentTime; el.pause(); } }
    else if (hotpotDeadline && want() !== cur) sync(false, 0);
    else if (cur && unlocked && allowed(cur)) { seekHotpot(cur); var p = el.play(); if (p) p.catch(function () {}); fadeTo(target(), 600); }
  });

  /* ---------- 顶栏的「设置」（2026-10-25：原来的「声音」按钮改为设置，里面有声音和技能特效开关） ---------- */
  var btn = document.getElementById('snd-btn'), menu = document.getElementById('snd-menu');
  var crewOptions = { players:'隐藏人机玩家', activity:'隐藏人机玩家动态', broadcast:'隐藏人机玩家播报', invites:'隐藏人机玩家竞技邀请' };
  function drawBtn() { if (btn) { btn.setAttribute('aria-label', '设置。战斗音乐' + (cfg.music ? '开' : '关') + '，界面音乐' + (cfg.ui ? '开' : '关') + '，战斗音效' + (cfg.sfx ? '开' : '关') + '，操作音效' + (cfg.controls ? '开' : '关') + '，音量 ' + cfg.vol); } }
  function drawMenu() {
    if (!menu) return;
    var any = cfg.music || cfg.ui || cfg.sfx || cfg.controls, fxOn = window.HSFX ? HSFX.on() : true;
    var focused = menu.contains(document.activeElement) ? document.activeElement.id : '', oldBody = menu.querySelector('.settings-body'), top = oldBody ? oldBody.scrollTop : 0;
    menu.innerHTML = '<section class="soc-box settings-box" role="dialog" aria-modal="true" aria-labelledby="settings-heading"><header class="settings-header"><h2 id="settings-heading">设置</h2><button type="button" class="btn ghost" data-settings-close aria-label="关闭设置">×</button></header><div class="settings-body">' +
      '<section class="settings-section settings-audio"><h3>声音</h3>' +
      '<label class="snd-row"><input type="checkbox" id="snd-music"' + (cfg.music ? ' checked' : '') + '> 战斗音乐</label>' +
      '<label class="snd-row"><input type="checkbox" id="snd-ui"' + (cfg.ui ? ' checked' : '') + '> 界面音乐</label>' +
      '<label class="snd-row"><input type="checkbox" id="snd-sfx"' + (cfg.sfx ? ' checked' : '') + '> 战斗音效</label>' +
      '<label class="snd-row"><input type="checkbox" id="snd-controls" data-no-control-sound' + (cfg.controls ? ' checked' : '') + '> 操作音效</label>' +
      '<label class="snd-row snd-vol' + (any ? '' : ' off') + '">音量 <input type="range" id="snd-vol" min="0" max="100" step="5" value="' + cfg.vol + '"' + (any ? '' : ' disabled') + '><output id="snd-out">' + cfg.vol + '</output></label>' +
      '<label class="snd-track">主界面音乐<select id="snd-uitrack"><option value="christmas"' + (cfg.uiTrack === 'christmas' ? ' selected' : '') + '>Christmas Day（圣诞活动）</option><option value="new"' + (cfg.uiTrack === 'new' ? ' selected' : '') + '>' + NAMES.ui + '</option><option value="old"' + (cfg.uiTrack === 'old' ? ' selected' : '') + '>' + NAMES.uiOld + '</option></select></label></section>' +
      '<section class="settings-section"><h3>界面</h3><label class="snd-row settings-text-size">字体大小 <input type="range" id="set-text-size" min="90" max="130" step="5" value="' +
      HSTEXT.percent() + '"><output id="set-text-size-value" for="set-text-size">' + HSTEXT.percent() + '%</output></label>' +
      (window.HSHOMESCREEN ? '<button type="button" class="btn" data-set-home-screen>添加到主屏幕</button>' : '') +
      '<label class="snd-row"><input type="checkbox" id="set-christmas-theme"' + (window.HSSEASON && HSSEASON.on() ? ' checked' : '') + '> 圣诞主题</label></section>' +
      '<section class="settings-section"><h3>对战</h3><label class="snd-row"><input type="checkbox" id="set-fx"' + (fxOn ? ' checked' : '') + '> 技能特效</label><label class="snd-row"><input type="checkbox" id="set-shake"' + (window.HSFX && !HSFX.shake() ? '' : ' checked') + '> 普通命中抖动</label></section>' +
      '<section class="settings-section settings-crew"><h3>人机玩家设置</h3><div class="settings-crew-options">' + Object.keys(crewOptions).map(function (key) {
        return '<label class="snd-row"><input type="checkbox" id="set-crew-' + key + '" data-crew-setting="' + key + '"' + (HSCREW.hidden(key) ? ' checked' : '') + '> ' + crewOptions[key] + '</label>';
      }).join('') + '</div></section>' +
      '<section class="settings-section settings-game"><h3>游戏</h3>' + (window.CLOUD && CLOUD.user && CLOUD.user() ? '<p class="hint">当前账号：' + String(CLOUD.user()).replace(/[&<>"']/g,function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }) + '</p>' : '') + '<div class="settings-actions">' +
      (window.CLOUD && CLOUD.user && CLOUD.user() ? '<button type="button" class="btn" data-set-account="1">账号管理</button>' : '') + '<button type="button" class="btn" data-set-about="1">关于游戏</button></div></section></div></section>';
    menu.querySelector('.settings-body').scrollTop = top;
    if (focused && document.getElementById(focused)) document.getElementById(focused).focus({ preventScroll:true });
  }
  function closeSettings(focus) {
    menu.hidden = true; menu.classList.remove('soc-dlg'); btn.setAttribute('aria-expanded', 'false');
    if (focus !== false) btn.focus({ preventScroll:true });
  }
  function openSettings() {
    if (window.HSACC && HSACC.closePersonal) HSACC.closePersonal(false);
    menu.classList.add('soc-dlg'); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); drawMenu();
    menu.querySelector('[data-settings-close]').focus({ preventScroll:true });
  }
  if (btn && menu) {
    drawBtn();
    btn.addEventListener('click', function (e) { e.stopPropagation(); if (menu.hidden) openSettings(); else closeSettings(); });
    menu.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === menu || e.target.closest('[data-settings-close]')) { closeSettings(); return; }
      if (e.target.closest('[data-set-home-screen]')) { HSHOMESCREEN(); return; }
      var account = e.target.closest('[data-set-account]'), about = e.target.closest('[data-set-about]');
      if (!account && !about) return;
      closeSettings();
      if (account && window.CLOUD && CLOUD.account) CLOUD.account();
      if (about && window.HSBOARD) HSBOARD.about();
    });
    menu.addEventListener('input', function (e) {
      if (e.target.id === 'set-text-size') {
        HSTEXT.set(+e.target.value);
        document.getElementById('set-text-size-value').textContent = HSTEXT.percent() + '%';
        if (window.HSBAGVIEW) HSBAGVIEW.sync();
      }
      if (e.target.id === 'snd-vol') { cfg.vol = +e.target.value; document.getElementById('snd-out').textContent = cfg.vol; saveCfg(); drawBtn(); updateEffectGains(); if (cur) fadeTo(target(), 150); }
    });
    menu.addEventListener('change', function (e) {
      if (e.target.dataset.crewSetting) { HSCREW.set(e.target.dataset.crewSetting, e.target.checked); return; }
      if (e.target.id === 'snd-uitrack') {
        cfg.uiTrack = e.target.value; cfg.uiOld = cfg.uiTrack === 'old'; saveCfg(); TRACKS.ui = cfg.uiTrack === 'christmas' ? TRACKS.christmasDay : cfg.uiTrack === 'old' ? UI_OLD : UI_NEW; delete pos.ui;
        if (el.dataset.k === 'ui') { el.dataset.k = ''; if (cur === 'ui') sync(true, 300); }
        return;
      }
      if (e.target.id === 'set-christmas-theme') { if(window.HSSEASON)HSSEASON.set(e.target.checked); return; }
      if (e.target.id === 'set-fx') { if (window.HSFX) HSFX.set(e.target.checked); return; }
      if (e.target.id === 'set-shake') { if (window.HSFX) HSFX.setShake(e.target.checked); return; }
      var setting = { 'snd-music':'music', 'snd-ui':'ui', 'snd-sfx':'sfx', 'snd-controls':'controls' }[e.target.id];
      if (!setting) return;
      cfg[setting] = e.target.checked; saveCfg(); drawBtn(); drawMenu();
      if (setting === 'controls') { updateEffectGains(); if (cfg.controls) controlFx('select'); }
      else if (setting === 'sfx') { updateEffectGains(); setLevel(level); }
      else sync(false, 300);
    });
    window.addEventListener('crew-settings-change', function (e) {
      var input = document.getElementById('set-crew-' + e.detail);
      if (input) input.checked = HSCREW.hidden(e.detail);
    });
    menu.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); closeSettings(); return; }
      if (e.key !== 'Tab') return;
      var list = Array.from(menu.querySelectorAll('button,input,select')).filter(function (n) { return !n.disabled && n.getClientRects().length; }), first = list[0], last = list[list.length-1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  window.HSAUDIO = { closeSettings: closeSettings, play: play, stop: stop, scene: setScene, hotpot: setHotpot, hold: hold, battleFx: battleFx, tracks: TRACKS, src: function (k) { return k === 'uiOld' ? UI_OLD + V : k === 'uiNew' ? UI_NEW + V : TRACKS[k] ? trackSrc(k) : null; }, vol: function () { return cfg.vol / 100; }, now: function () { return { battle: battle, scene: scene, cur: cur, playing: !el.paused }; } };
  window.HSAUDIO.context = function () { unlock(); return ctx; };
  window.HSAUDIO.controlFx = controlFx;
  window.HSAUDIO.rewardFx = rewardFx;
})();
