/* ==========================================================
 * 竞技对战界面
 * 选精灵、背包、图鉴、对战画面与动画（对外提供 window.HSUI / window.HSBATTLE）
 * ========================================================== */

(function () {
  var $ = function (id) { return document.getElementById(id); };
  var WIKI_SP = SP.concat(EXTRA_SP);
  var app = { loadout: {}, bag: ['dragon', 'leaf', 'squid', 'pluto', 'tagore'], sel: 'dragon', screen: 'builder', S: null, logHTML: '', fast: false, lastP: null, lastA: null };
  WIKI_SP.forEach(function (s) { app.loadout[s.id] = s.def.slice(); });
  // 竞技对战里给每只精灵选好的技能：记在存档里（跟着云存档同步），下次再用同一只精灵时沿用这套
  var LOADOUT_KEY = 'hs-loadout-v1';
  try {
    var savedL = JSON.parse(localStorage.getItem(LOADOUT_KEY) || 'null');
    if (savedL && typeof savedL === 'object') Object.keys(savedL).forEach(function (id) {
      var s = SPMAP[id], lo = savedL[id];
      if (!s || !app.loadout[id] || !Array.isArray(lo)) return;
      var own = s.moves.concat(s.hidden);
      lo = lo.map(function (n) { return moveName(n, id); }).filter(function (n, i, a) { return M[n] && own.indexOf(n) >= 0 && a.indexOf(n) === i; }).slice(0, 4);
      if (lo.length) app.loadout[id] = lo;
    });
  } catch (e) {}
  function saveLoadout() {
    // 只记和默认配招不一样的，存档小一点
    var o = {};
    WIKI_SP.forEach(function (s) { var lo = app.loadout[s.id]; if (lo && lo.join('|') !== s.def.join('|')) o[s.id] = lo.slice(); });
    try { localStorage.setItem(LOADOUT_KEY, JSON.stringify(o)); } catch (e) {}
  }
  var busy = false, quitArmed = 0;
  app.mode = 'sandbox';
  app.rank = { r: 0, stars: 0, w: 0, l: 0, best: 0 };
  try { var savedR = JSON.parse(localStorage.getItem('hs-rank-v1') || 'null'); if (savedR && savedR.r != null) app.rank = savedR; } catch (e) {}

  app.rank = fixRank(RANK_SEASON.state(app.rank));
  try { var sm = localStorage.getItem('hs-mode'); if (sm === 'rank' || sm === 'brawl') app.mode = sm; } catch (e) {}
  // 平衡排位：每局系统给出两套强度相同的阵容，二选一
  app.draft = null;
  try { var savedD = JSON.parse(localStorage.getItem('hs-draft-v1') || 'null'); if (savedD && savedD.season === RANK_SEASON.id && savedD.opts) app.draft = savedD; } catch (e) {}
  function saveDraft() { try { localStorage.setItem('hs-draft-v1', JSON.stringify(app.draft)); } catch (e) {} }
  function ensureDraft() {
    if (!app.draft || app.draft.season !== RANK_SEASON.id || app.draft.used) {
      if (srvOn()) {   // 用服务器网址玩时：本局阵容由服务器抽（2026-10-25）
        if (!app.draft || !app.draft.loading) { app.draft = { opts: null, loading: true, pick: null, order: null }; fetchDraft(); }
        return app.draft;
      }
      app.draft = { season: RANK_SEASON.id, opts: drawDraft(), pick: null, order: null }; saveDraft();
    }
    return app.draft;
  }
  function srvOn() { return !!(window.CLOUD && CLOUD.user && CLOUD.user() && CLOUD.pve); }
  function fetchDraft() {
    var L = LOADER.show('正在抽取本局阵容～'); L.to(0.9);
    CLOUD.pve({ op: 'draft' }).then(function (r) {
      if (r && r.ok && r.keys) applyKeys(r.keys); else app.draft = null;
      L.done(function () { if (app.screen !== 'battle') renderBuilder(); });
    }, function () { L.close(); });
  }
  // 服务器改过的存档项（段位、本局阵容）：换上
  function applyKeys(keys) {
    Object.keys(keys || {}).forEach(function (k) {
      var v = keys[k]; if (typeof v !== 'string') return;
      try { localStorage.setItem(k, v); } catch (e) {}
      try { if (k === 'hs-rank-v1') app.rank = fixRank(JSON.parse(v)); if (k === 'hs-draft-v1') app.draft = JSON.parse(v); } catch (e) {}
    });
  }
  function B() { if (app.mode !== 'rank') return app.bag; var d = ensureDraft(); return d.pick == null ? [] : d.order; }
  // 沙盒：对战 / 训练
  app.source = 'wiki';
  function ownSandbox() { return app.mode === 'sandbox' && app.source === 'backpack' && !training(); }
  function ownTeam() { return window.HSACC && HSACC.ready() ? ACC.team(HSACC.acc()).slice(0, 5) : []; }
  app.sub = 'battle'; app.train = { lv: 100, def: 50 };
  try { var savedT = JSON.parse(localStorage.getItem('hs-train-v1') || 'null'); if (savedT) { app.sub = savedT.sub || 'battle'; app.train = savedT.train || app.train; } } catch (e) {}
  function saveTrain() { try { localStorage.setItem('hs-train-v1', JSON.stringify({ sub: app.sub, train: app.train })); } catch (e) {} }
  function training() { return app.mode === 'sandbox' && app.sub === 'train'; }
  function saveRank() { try { localStorage.setItem('hs-rank-v1', JSON.stringify(app.rank)); } catch (e) {} }
  function saveMode() { try { localStorage.setItem('hs-mode', app.mode); } catch (e) {} }
  function starsHTML(n, r) {
    if (r === RANKS.length - 1) return '<span class="stars king">★ ×' + n + '</span>';
    var h = ''; for (var i = 0; i < 3; i++) h += '<i class="' + (i < n ? 'on' : '') + '">★</i>'; return '<span class="stars">' + h + '</span>';
  }
  function rankBadge(r, dv) { return '<span class="rbadge" style="--rc:' + RANK_COLOR[r] + '">' + rankFull(r, dv) + '</span>'; }
  function renderMode() {
    try { app.rank = fixRank(RANK_SEASON.state(JSON.parse(localStorage.getItem('hs-rank-v1') || 'null'))); } catch (e) {}
    var src = $('sandbox-source'); if (src) { src.hidden = app.mode !== 'sandbox' || training(); src.querySelectorAll('[data-sandbox-source]').forEach(function (b) { b.classList.toggle('on', b.dataset.sandboxSource === app.source); }); }
    // 精灵大乱斗：读完支线「精灵大乱斗」（孝感大厅 · Dr.黄）后才开放；面板由 social.js 绘制，其他配置区先收起来
    var hs = !!(window.HSACC && window.HSACC.ready()), bwOpen = hs && window.HSACC.brawlOpen();
    if (hs && app.mode === 'brawl' && !bwOpen) app.mode = 'sandbox';   // 账号读进来之后再判断，避免刷新时丢掉上次选的模式
    if (!bwOpen) $('brawl-sub').textContent = '未开放 · 持有 3 只精灵后，去孝感大厅找 Dr.黄';
    var bw = app.mode === 'brawl' && bwOpen;
    $('brawl').hidden = !bw; document.querySelector('#builder .bagbox').hidden = bw;
    if (bw) { $('rankcard').hidden = true; $('subbar').hidden = true; if (window.HSBRAWL) window.HSBRAWL.render(); if (window.HSARENA) HSARENA.sync(); return; }
    var rc = $('rankcard'); rc.hidden = app.mode !== 'rank';
    $('subbar').hidden = app.mode !== 'sandbox';
    $('sub-battle').classList.toggle('on', app.sub === 'battle'); $('sub-battle').setAttribute('aria-selected', app.sub === 'battle');
    $('sub-train').classList.toggle('on', app.sub === 'train'); $('sub-train').setAttribute('aria-selected', app.sub === 'train');
    $('sub-hint').textContent = app.sub === 'train' ? '对木桩练习出招，统计每个技能造成的伤害' : '与随机配置的电脑对战';
    if (app.mode === 'rank') {
      var R = app.rank, ladder = RANKS.map(function (n, i) { return '<li class="' + (i < R.r ? 'done' : i === R.r ? 'cur' : '') + '" style="--rc:' + RANK_COLOR[i] + '" title="' + n + '">' + n + '</li>'; }).join('');
      rc.innerHTML = '<div class="rc-main">' + '<span class="chip">S2</span>' + rankBadge(R.r, R.dv) + starsHTML(R.stars, R.r) +
        '<div class="rc-txt"><b>当前段位：' + rankFull(R.r, R.dv) + '</b><span>对手特点：' + esc(rankDesc(R.r, R.stars, R.dv)) + '</span>' +
        '<span class="rc-rule">每局胜利获得 1 星，集满 3 星晋级；每局失败扣除 1 星，0 星时失败将降级。铂金到宗师每个段位分为 V、IV、III、II、I 五个小段，从 V 开始往上升，每个小段 3 星，小段越高电脑越强。' + (R.r === RANKS.length - 1 ? '王者段位不封顶，星数越高，电脑越强、越会玩，对手阵容也会比你稍强（最多算到 ' + KING_CAP + ' 星）。' : '双方阵容的综合实力相当。') + '开战时可查看对方携带的精灵，局内可通过「对方精灵」再次查看。每局最多 ' + MAX_TURNS + ' 回合，届时剩余精灵多的一方获胜，数量相同则为平局，星数不变。</span></div>' +
        '<div class="rc-rec"><span>战绩：' + R.w + ' 胜 ' + R.l + ' 负</span><span>最高段位：' + rankFull(R.best || 0, R.bestDv) + ((R.best || 0) === RANKS.length - 1 ? ' ' + Math.max(R.kingBest || 0, R.r === RANKS.length - 1 ? R.stars : 0) + ' 星' : '') + '</span></div></div>' +
        '<button type="button" class="btn ghost" data-arena-rank-stats>每周精灵榜</button><button type="button" class="btn ghost" data-arena-rules>赛季规则与奖励</button><button type="button" class="btn ghost" data-arena-token>代币商店</button>';
    }
  }
  // 平衡排位的经验：和精灵大乱斗一样写清楚规则，并显示今天的进度
  function rankExpHTML() {
    if (!(window.HSACC && HSACC.rankToday && HSACC.ready && HSACC.ready())) return '';
    var E = HSACC.RANK_EXP, n = Math.min(HSACC.rankToday(), E.n);
    return '<ul class="bw-rules rk-rules"><li>每局奖励 <b>' + HSACC.fmt(E.exp) + '</b> 累积经验和 <b>' + (E.token || 0) + '</b> 竞技代币（胜负、平局都算，认输没有），每天前 <b>' + E.n + '</b> 局有奖励，0 点（北京时间）刷新。</li></ul>' +
      '<div class="bw-prog rk-prog"><span>今天的平衡排位经验</span><b>' + n + ' / ' + E.n + ' 局 · ' + HSACC.fmt(n * E.exp) + ' / ' + HSACC.fmt(E.n * E.exp) + '</b><span class="pbar"><i style="width:' + (n / E.n * 100) + '%"></i></span></div>';
  }
  $('sub-battle').addEventListener('click', function () { app.sub = 'battle'; saveTrain(); renderMode(); renderBuilder(); });
  $('sub-train').addEventListener('click', function () { app.sub = 'train'; saveTrain(); renderMode(); renderBuilder(); });
  function setLv(v) { v = Math.max(1, Math.min(100, Math.round(+v || 1))); app.train.lv = v; $('ts-lv').value = v; $('ts-lvr').value = v; saveTrain(); renderTrainNote(); }
  $('ts-lvr').addEventListener('input', function () { setLv(this.value); });
  $('ts-lv').addEventListener('change', function () { setLv(this.value); });
  ['0', '50', '100'].forEach(function (v) { $('ts-def' + v).addEventListener('change', function () { if (this.checked) { app.train.def = +v; saveTrain(); renderTrainNote(); } }); });
  function renderTrainNote() {
    var lv = app.train.lv, d = app.train.def;
    $('ts-note').textContent = '木桩不会攻击、体力无限，等级与我方相同（LV' + lv + '），物防 / 特防为 ' + calcStat(d, 'def', lv) + '。名义体力 ' + calcStat(100, 'hp', lv) + '，仅供按比例计算的效果使用，每次受到伤害后立即回满。';
  }
  function renderTrain() {
    var s = SPMAP[app.sel], lo = app.loadout[app.sel];
    $('ts-mon').innerHTML = '<img src="' + SPRITES[s.id] + '" alt=""><div><span class="nm">' + s.name + '</span> ' + tchips(s.types) +
      '<p class="hint">点击出战精灵配置技能，通过选择面板切换训练精灵。</p><p class="ts-moves">' + (lo.length ? lo.map(function (n) { return M[n].name; }).join('、') : '尚未选择技能') + '</p></div>';
    $('ts-lv').value = app.train.lv; $('ts-lvr').value = app.train.lv; $('ts-def' + app.train.def).checked = true; renderTrainNote();
  }
  $('mode-sandbox').addEventListener('click', function () { app.mode = 'sandbox'; saveMode(); renderMode(); renderBuilder(); });
  $('mode-brawl').addEventListener('click', function () {
    if (!(window.HSACC && window.HSACC.ready() && window.HSACC.brawlOpen())) { var t = '精灵大乱斗还没开放：持有 3 只精灵后，去星际探索 · 荆楚号 · 孝感大厅找 Dr.黄。'; if (window.HSACC) window.HSACC.toast(t); else flashMsg(t); return; }
    app.mode = 'brawl'; saveMode(); renderMode();
  });
  $('mode-rank').addEventListener('click', function () { app.mode = 'rank'; saveMode(); if (ensureDraft().pick != null) app.sel = B()[0]; else if (!RANK_ROSTER.some(function (s) { return s.id === app.sel; })) app.sel = RANK_ROSTER[0].id; renderMode(); renderBuilder(); });


  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tchip(t) { return '<span class="chip tchip" style="background:' + (TYPE_COLOR[t] || '#9a958a') + '">' + t + '</span>'; }
  function tchips(ts) { return ts.map(tchip).join(''); }
  // 道具图标（占位，之后换成正式立绘）
  function genIcon(shape, c, g) {
    var o = '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">', t = '';
    var txt = function (y, sz, col) { return g && g.length === 1 && !/[✦⚡]/.test(g) ? '<text x="32" y="' + y + '" text-anchor="middle" font-size="' + (sz || 15) + '" font-weight="700" fill="' + (col || '#23222b') + '" stroke="none">' + g + '</text>' : g ? '<text x="32" y="' + y + '" text-anchor="middle" font-size="' + (sz || 15) + '" stroke="none" fill="#fff">' + g + '</text>' : ''; };
    if (shape === 'gem') t = '<path d="M20 12h24l12 14-24 28L8 26z" fill="' + c + '"/><path d="M8 26h48M20 12l6 14 6 28 6-28 6-14" fill="none" stroke-width="2"/><path d="M24 18l-4 6" stroke="#fff" stroke-width="2.5"/>';
    else if (shape === 'drop') t = '<path d="M32 6C24 20 14 30 14 40a18 18 0 0 0 36 0C50 30 40 20 32 6z" fill="' + c + '"/><path d="M24 38a8 8 0 0 0 6 10" stroke="#fff" fill="none"/>';
    else if (shape === 'pile') t = '<path d="M8 52c4-14 12-22 24-26 12 4 20 12 24 26z" fill="' + c + '"/><circle cx="26" cy="40" r="2.5" fill="' + (g || '#fff') + '" stroke-width="1"/><circle cx="38" cy="44" r="2" fill="' + (g || '#fff') + '" stroke-width="1"/><circle cx="32" cy="34" r="2" fill="' + (g || '#fff') + '" stroke-width="1"/>';
    else if (shape === 'orb') t = '<circle cx="32" cy="32" r="22" fill="' + c + '"/><path d="M20 24a14 14 0 0 1 10-8" stroke="#fff" fill="none" stroke-width="3"/>' + txt(39, 16);
    else if (shape === 'moon') t = '<path d="M40 8a24 24 0 1 0 14 40A20 20 0 0 1 40 8z" fill="' + c + '"/><circle cx="24" cy="30" r="2.5" fill="#fff" stroke="none"/>';
    else if (shape === 'twig') t = '<path d="M14 54L44 14M30 34l14-4M24 42l-10-6" fill="none" stroke="' + c + '" stroke-width="7"/><path d="M14 54L44 14M30 34l14-4M24 42l-10-6" fill="none" stroke-width="1.5"/><path d="M44 14c6-2 10 2 8 8-6 0-9-3-8-8z" fill="#6fbf4a" stroke-width="2"/>';
    else if (shape === 'coin') t = '<circle cx="32" cy="32" r="22" fill="' + c + '"/><circle cx="32" cy="32" r="16" fill="none" stroke="#c9b26a" stroke-width="2"/>' + txt(38, 16, '#e9d27a');
    else if (shape === 'flask') t = '<path d="M26 6h12v12l12 22c3 7-2 16-10 16H24c-8 0-13-9-10-16l12-22z" fill="#fff"/><path d="M16 40h32c2 8-2 14-8 14H24c-6 0-10-6-8-14z" fill="' + c + '" stroke-width="0"/><path d="M26 6h12v12l12 22c3 7-2 16-10 16H24c-8 0-13-9-10-16l12-22z" fill="none"/>' + txt(32, 13);
    else if (shape === 'pill') t = '<g transform="rotate(-35 32 32)"><rect x="10" y="22" width="44" height="20" rx="10" fill="#fff"/><path d="M32 22h12a10 10 0 0 1 0 20H32z" fill="' + c + '"/><rect x="10" y="22" width="44" height="20" rx="10" fill="none"/></g>' + txt(54, 12);
    else if (shape === 'fruit') t = '<path d="M32 18c-14-6-24 4-22 18 2 12 12 20 22 18 10 2 20-6 22-18 2-14-8-24-22-18z" fill="' + c + '"/><path d="M32 18c0-6 2-10 6-12" fill="none"/><path d="M34 12c6-4 12-2 14 2-6 4-11 3-14-2z" fill="#6fbf4a" stroke-width="2"/><path d="M20 28a8 8 0 0 1 6-6" stroke="#fff" fill="none"/>' + (g ? '<text x="46" y="52" font-size="14" stroke="none" fill="#fff4b0">' + g + '</text>' : '');
    else if (shape === 'seed') t = '<ellipse cx="32" cy="34" rx="13" ry="18" fill="' + c + '" transform="rotate(20 32 34)"/><path d="M28 22c2 8 2 16 0 24" fill="none" stroke-width="1.5"/>';
    else if (shape === 'leaf') t = '<path d="M10 54C10 26 28 10 54 10c0 26-16 44-44 44z" fill="' + c + '"/><path d="M12 52L44 20" fill="none" stroke-width="2"/>';
    else if (shape === 'grain') t = '<ellipse cx="22" cy="36" rx="7" ry="11" fill="' + c + '"/><ellipse cx="36" cy="30" rx="7" ry="11" fill="' + c + '"/><ellipse cx="44" cy="42" rx="7" ry="11" fill="' + c + '"/>';
    else if (shape === 'ticket') t = '<path d="M8 18h48v8a6 6 0 0 0 0 12v8H8v-8a6 6 0 0 0 0-12z" fill="' + c + '"/><path d="M22 18v28" stroke-dasharray="3 3" stroke-width="2"/>' + txt(38, 15);
    else if (shape === 'flower') t = [0, 72, 144, 216, 288].map(function (d) { return '<ellipse cx="32" cy="17" rx="8" ry="11" fill="' + c + '" transform="rotate(' + d + ' 32 32)"/>'; }).join('') + '<circle cx="32" cy="32" r="7" fill="#f3d36b"/>';
    else if (shape === 'box') t = '<rect x="10" y="14" width="44" height="38" rx="6" fill="' + c + '"/><rect x="18" y="22" width="28" height="14" rx="3" fill="#e6f1ff"/>' + txt(48, 11, '#fff');
    return o + t + '</g></svg>';
  }
  function insBadge(c, ch, lim) {   // 刻印徽章：六边形底座 + 中间一个字
    return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round"><path d="M32 4 56 18v28L32 60 8 46V18z" fill="' + c + '"/><path d="M32 12 49 22v20L32 52 15 42V22z" fill="' + (lim ? '#fff8e1' : '#f4f6f8') + '" stroke-width="2"/>' +
      (lim ? '<path d="M32 4l4 6h-8zM56 18l-2 7-5-5zM8 18l7 2-5 5z" fill="#fff4b0" stroke-width="1.5"/>' : '') + '</g><text x="32" y="40" text-anchor="middle" font-size="20" font-weight="700" fill="#23222b" font-family="sans-serif">' + ch + '</text></svg>';
  }
  function itemIcon(k) {
    if (k === 'fertilizer') return genIcon('box', '#76a763', '肥');
    if (k === 'fruit1' || k === 'fruit2') return '<img class="it-ic it-px" src="images/items/' + (k === 'fruit1' ? 'growth_fruit' : 'rapid_growth_fruit') + '.png" alt="">';
    if (k === 'fireNote') return '<img class="it-ic" src="images/items/fire_note.svg" alt="">';
    // 2026-10-25：活力花卉、药草、hp 药水、pp 药水换成像素小图；药水右下角的小标写着回复多少
    var PX = { exp: 'exp', energy: 'energy', c_flower: 'flower', c_herb: 'herb', pot100: ['hp_potion', '100'], pot200: ['hp_potion', '200'], pp5: ['pp_potion', '5'], pp10: ['pp_potion', '10'], pp15: ['pp_potion', '15'], pp20: ['pp_potion', '20'], m_psac: 'poison_sac', antidote: 'antidote', ev50: ['ev_potion', '50'], evAny: ['ev_potion', '100'] }[k];
    if (k === 'nameTag') return '<img class="it-ic it-px" src="images/items/name_tag.jpg" alt="">';
    if (k === 'grail') return '<img class="it-ic" src="images/items/grail.webp" alt="">';
    if (k === 'relPt') return '<img class="it-ic" src="images/items/rel_pt.svg" alt="">';   // 放生点数（2026-11-01）   // 圣杯（2026-11-01）
    if (k === 'iceAncient') return '<img class="it-ic" src="images/items/ice_ancient.webp" alt="">';   // 远古冰块
    if (k === 'g_core') return '<img class="it-ic" src="images/items/saint_quartz.webp" alt="">';   // 圣晶石（原星核）
    if (PX) { var f = typeof PX === 'string' ? PX : PX[0], tag = typeof PX === 'string' ? '' : PX[1]; return tag ? '<span class="it-ic it-tagged"><img class="it-px" src="images/items/' + f + '.png" alt=""><b class="it-tag' + (f === 'pp_potion' ? ' pp' : f === 'ev_potion' ? ' ev' : '') + '">' + tag + '</b></span>' : '<img class="it-ic it-px" src="images/items/' + f + '.png" alt="">'; }
    if (k === 'c_bowl') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +
      '<path d="M12 30c0-9 9-15 20-15s20 6 20 15z" fill="#fffaf0"/><circle cx="24" cy="23" r="1.6" fill="#e9dcc0" stroke-width="1"/><circle cx="35" cy="20" r="1.6" fill="#e9dcc0" stroke-width="1"/><circle cx="41" cy="26" r="1.6" fill="#e9dcc0" stroke-width="1"/>' +
      '<path d="M8 30h48c0 12-10 21-24 21S8 42 8 30z" fill="#c9553a"/><path d="M14 38h36" stroke="#f3d36b" stroke-width="2"/><path d="M24 51h16v5H24z" fill="#a8432c"/></g></svg>';
    if (k === 'm_sj' || k === 'm_xml') return '<img class="it-ic" src="images/items/' + (k === 'm_sj' ? 'shajiang' : 'xiaomila') + '.webp" alt="">';   // 第十六段剧情里采的沙姜 / 小米辣（2026-10-31）
    if (k === 'm_lcleaf' || k === 'e_leafcat') return '<img class="it-ic" src="images/items/' + (k === 'm_lcleaf' ? 'lc_leaf' : 'lc_essence') + '.webp" alt="">';   // 叶子喵的叶片 / 叶子喵的精元（手绘）
    if (k === 'm_cu' || k === 'm_fe') return '<img class="it-ic it-px" src="images/items/' + (k === 'm_cu' ? 'ore_coal' : 'ore_iron') + '.png" alt="">';   // 煤炭 / 铁矿（像素小图标）
    if (k === 'm_horn') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round"><path d="M10 40c10-2 24-10 34-24l8 6c-6 14-18 26-36 30z" fill="#e6b45a"/><path d="M44 16l8 6 6-10-8-4z" fill="#c9553a"/><path d="M14 46l-4 8 8-2" fill="#f3d36b"/><path d="M22 40c6-3 12-8 18-15" stroke="#fff3d0" stroke-width="2" fill="none"/></g></svg>';
    if (k === 'm_mcry') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round"><path d="M32 6 46 22 40 56H24L18 22z" fill="#7d6ad8"/><path d="M32 6 38 22 32 56 26 22z" fill="#a99af0"/><path d="M18 22h28" fill="none"/></g><path d="M27 14l3-4" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>';   // 马亚尔晶体
    if (k === 'm_hfhorn') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round"><path d="M18 52c2-16 10-30 26-40-4 14-6 28-14 40z" fill="#d9773a"/><path d="M28 44c2-8 6-16 12-22" stroke="#ffd36b" stroke-width="2" fill="none"/></g></svg>';
    if (k === 'xmasBell') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#58362b" stroke-width="2.5" stroke-linejoin="round"><path d="M28 15v-4a4 4 0 018 0v4" fill="none"/><path d="M13 46c6-6 5-12 6-19 1-15 25-15 26 0 1 7 0 13 6 19z" fill="#e6bc50"/><path d="M12 46h40v6H12z" fill="#f3d779"/><path d="M27 53a5 5 0 0010 0" fill="#bf8e2c"/><path d="M32 15l-12-5-2 10 14-3 12 3 2-10z" fill="#bd3b44"/></g></svg>';
    if (k === 'xmasCandy') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><path d="M23 55V20a12 12 0 0124 0v5" fill="none" stroke="#58362b" stroke-width="14" stroke-linecap="round"/><path d="M23 55V20a12 12 0 0124 0v5" fill="none" stroke="#fff5df" stroke-width="9" stroke-linecap="round"/><path d="M19 48l8-5m-8-8l8-5m-6-13l8 3m7-11l2 9m10 3l-9 2" fill="none" stroke="#bd3b44" stroke-width="5"/></svg>';
    if (k === 'formDev') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +
      '<rect x="10" y="16" width="44" height="34" rx="8" fill="#e6eaf0"/><circle cx="32" cy="33" r="11" fill="#2b2a33"/><path d="M26 33a6 6 0 0 1 10-4.5M38 33a6 6 0 0 1-10 4.5" stroke="#8fd3ff" stroke-width="2.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M36 26l1 3-3 0M28 40l-1-3 3 0" stroke="#8fd3ff" stroke-width="2" fill="none"/><rect x="24" y="10" width="16" height="6" rx="2" fill="#c42f3a"/><circle cx="48" cy="22" r="2.5" fill="#f3d36b" stroke-width="1.5"/></g></svg>';
    if (k === 'rename') return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +
      '<rect x="8" y="14" width="48" height="36" rx="6" fill="#fbfaf3"/><path d="M8 24h48" /><rect x="14" y="31" width="14" height="13" rx="3" fill="#e8d080"/>' +
      '<path d="M33 34h16M33 41h10" stroke-linecap="round"/><path d="M44 50l12-12 4 4-12 12h-4z" fill="#c42f3a" stroke-width="2"/></g></svg>';
    // 刻印（2026-11-01）：常规刻印是银色 / 金色的徽章，限定刻印按属性着色
    if (typeof GROW !== 'undefined' && GROW.HATCH[k] && GROW.HATCH[k].sum && SPMAP[GROW.HATCH[k].sid]) return '<span class="it-ic it-ess' + (GROW.HATCH[k].sum === 'up' ? ' up' : '') + '"><img src="' + formImg(SPMAP[GROW.HATCH[k].sid], 0) + '" alt=""></span>';   // 召唤的精元：带光晕的一阶立绘
    if (typeof SUMMON !== 'undefined' && SUMMON.INS[k]) {
      var inscription = SUMMON.INS[k];
      if (inscription.img) return '<img class="it-ic" src="' + inscription.img + '" alt="">';
      var limitedColors = { grass: '#4caf50', water: '#3b8fd9', fire: '#e8603c', elec: '#e8b830', ice: '#7fd3ef' };
      return insBadge(inscription.lim ? limitedColors[inscription.fx] : inscription.tier === 2 ? '#d9a62e' : '#9aa3ad', inscription.ch, !!inscription.lim);
    }
    // 2026-10-19：储存箱整理，各类道具补上图标（同一类用同一种形状，按颜色区分）
    if (typeof ENDLESS !== 'undefined' && ENDLESS.IT[k]) { var EI = ENDLESS.IT[k].ic; return genIcon(EI[0], EI[1], EI[2]); }   // 无尽作战的道具（2026-11-02）
    if (k === 'enTok') return genIcon('coin', '#2f3d6b', '尽');
    var G = {
      insChip: ['box', '#7b5ac8'], natRand: ['pill', '#c95fd0', '随'], phLeaf: ['leaf', '#7a3fa0'], evilTouch: ['gem', '#7951a3', '触'], fencArc: ['gem', '#b5452c'], fPt: ['coin', '#e86a8a', '友'], sumTok: ['coin', '#c9a227', '召'],
      e_phantom: ['orb', '#8f4fd0', '精'], e_kaleo: ['orb', '#5d8a3c', '精'], e_leaf: ['orb', '#4caf50', '精'], e_squid: ['orb', '#3b8fd9', '精'], e_shroom: ['orb', '#e8603c', '精'], e_turkey: ['orb', '#d9773a', '精'], e_siren: ['orb', '#4aa8c8', '精'], e_hauris: ['orb', '#7b5ac8', '精'],
      floraJade: ['gem', '#4caf50'], kbDrop: ['drop', '#3b8fd9'], ppAsh: ['pile', '#7a5d4a', '#ff8a3d'], ltOrb: ['orb', '#f2c94c', '⚡'], whFrost: ['gem', '#9fe3f5'], earthShard: ['orb', '#3aa7a0', '🌏'],
      moonStone: ['moon', '#9b87e6'], boneDust: ['pile', '#d9d4c7', '#fff'], tgPearl: ['orb', '#f0a43a'], brTwig: ['twig', '#8b6b3f'], deathTok: ['coin', '#2b2a33', '死'], deathEssence: ['gem', '#685086', '死'],
      hotpotPound: ['coin', '#c19c4e', '£'], hotpotApproval: ['gem', '#b9452f', '辣'], vocabCoin: ['coin', '#b57d3a', '词'],
      shipToken: ['coin', '#7b929c', '舰'], cooperStone: ['gem', '#75b9d4', '珀'], snowCrystal: ['gem', '#52a8c6', '雪'], e_cooper: ['orb', '#52a8c6', '精'], gneiss: ['gem', '#87958c', '岩'], ivGlen: ['flask', '#986d3c', '天'], highlandPt: ['gem', '#986d3c', '认'], e_glen: ['orb', '#986d3c', '精'], ivMoon: ['flask', '#e86fb2', '天'], ivBone: ['flask', '#b07ad9', '天'], ivReroll: ['flask', '#e86fb2', '重'], evAny: ['flask', '#d9534f', '学'], evTagore: ['flask', '#e08a2e', '学'],
      natAny: ['pill', '#8e6fd6', '性'], natTagore: ['flask', '#8e6fd6', '性'], evReset: ['pill', '#9aa0a6', '退'], fruit1: ['fruit', '#e74c3c'], fruit2: ['fruit', '#f39c12', '✦'],
      g_sand: ['pile', '#f2d58a', '#fff6c8'], g_core: ['orb', '#ff8a3d', '✦'], s_herb: ['seed', '#8bc34a'], s_flower: ['seed', '#4a90e2'], s_rice: ['seed', '#e8d9a8'], s_exp: ['seed', '#c79545'], c_exp: ['fruit', '#9ebc54', '经'], c_herb: ['leaf', '#4caf50'], c_flower: ['flower', '#5aa2f0'], c_rice: ['grain', '#f5f0dc'],
      mmTok: ['coin', '#4a6a8a', '明'], mmEye: ['orb', '#f2c94c', '眼'], e_leiming: ['orb', '#e8b830', '精'], e_odo: ['orb', '#5a7aa8', '精'], odoFin: ['gem', '#6a86b8'], hrDisk: ['coin', '#7b5ac8', '✦'], exp: ['orb', '#3b8fd9', '经'], energy: ['orb', '#e0a020', '能'],
      e_pluto: ['orb', '#5b4a8a', '精'], s2MonTicket: ['ticket', '#76a5b8', 'S2'], ctTicket: ['ticket', '#f2c94c', '券'], ctShare: ['ticket', '#b5452c', '享'], permit: ['ticket', '#c42f3a', '许'],
      tokens: ['coin', '#c58a43', '竞'], twTok: ['coin', '#5082a4', '塔'], merit: ['coin', '#c34a4e', '勋']
    }[k];
    if (G) return genIcon(G[0], G[1], G[2]);
    var C = { cap1: ['#7c97b8', '#e8eef6'], cap2: ['#c42f3a', '#f6e4e2'], cap3: ['#2b2a33', '#f3d36b'], pot1: ['#5aa469', '#e4f2e2'], pot2: ['#e08a2e', '#fbead4'], pot200: ['#2f8f86', '#d7f3ef'], pp5: ['#7fb6f2', '#e3effc'], pp10: ['#3f86dc', '#dbe8fa'], pp15: ['#2a4ca0', '#d6def5'] }[k] || ['#999', '#eee'];
    if (/^pp\d+$/.test(k)) return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +   // PP 药水：蓝色的瓶子，瓶身上写恢复几点
      '<path d="M26 6h12v10c8 3 13 10 13 19 0 12-9 22-19 22S13 47 13 35c0-9 5-16 13-19z" fill="#fff"/>' +
      '<path d="M15 36h34c0 11-8 19-17 19S15 47 15 36z" fill="' + C[0] + '" stroke-width="0"/><path d="M26 6h12v10c8 3 13 10 13 19 0 12-9 22-19 22S13 47 13 35c0-9 5-16 13-19z" fill="none"/>' +
      '<rect x="24" y="3" width="16" height="6" rx="2" fill="' + C[1] + '"/></g><text x="32" y="50" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" stroke="#23222b" stroke-width="0.6">' + k.slice(2) + '</text>' +
      '<text x="32" y="30" text-anchor="middle" font-size="9" font-weight="800" fill="' + C[0] + '">PP</text></svg>';
    if (k.indexOf('cap') === 0) return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +
      '<rect x="18" y="6" width="28" height="52" rx="12" fill="' + C[1] + '"/><path d="M18 26h28v12H18z" fill="' + C[0] + '"/>' +
      '<circle cx="32" cy="32" r="7" fill="#fff"/><circle cx="32" cy="32" r="3" fill="' + (k === 'cap3' ? '#f3d36b' : '#8fd3ff') + '" stroke-width="1.5"/>' +
      '<path d="M24 12h16" stroke-width="2" stroke-linecap="round"/></g>' + (k === 'cap3' ? '<text x="32" y="53" text-anchor="middle" font-size="9" font-weight="700" fill="#23222b">必捕</text>' : k === 'cap2' ? '<path d="M46 10l4-4M50 16h5" stroke="#c42f3a" stroke-width="2.5" stroke-linecap="round"/>' : '') + '</svg>';
    return '<svg class="it-ic" viewBox="0 0 64 64" aria-hidden="true"><g stroke="#23222b" stroke-width="2.5" stroke-linejoin="round">' +
      '<path d="M26 6h12v10c8 3 13 10 13 19 0 12-9 22-19 22S13 47 13 35c0-9 5-16 13-19z" fill="#fff"/>' +
      '<path d="M15 36h34c0 11-8 19-17 19S15 47 15 36z" fill="' + C[0] + '" stroke-width="0"/><path d="M26 6h12v10c8 3 13 10 13 19 0 12-9 22-19 22S13 47 13 35c0-9 5-16 13-19z" fill="none"/>' +
      '<rect x="24" y="3" width="16" height="6" rx="2" fill="' + C[1] + '"/><path d="M28 40h8M32 36v8" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>' +
      (k === 'pot2' ? '<path d="M50 8l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#f3d36b" stroke="#23222b" stroke-width="1.5"/>' : '') + '</svg>';
  }
  /* 通用拖动排序（2026-10-26）：list 里的子元素（带 data-k）按住拖动换位置，鼠标、触屏都可以；放手后 done(新顺序的 data-k 数组)。
   * 移动超过 6 像素才算拖动，否则当成普通点击 */
  // 2026-10-27：和精灵背包的拖动统一：拿起的卡片变淡，一张复制的卡片跟着手指/鼠标走，目标位置显示「放到这里」，松手才换位置。
  // 鼠标按住移动就拖；触屏长按 0.28 秒后拖（没长按就移动 = 正常滚动）；拖到面板上下边缘时自动滚动。同一时间只有一个拖动（SD）
  var SD = null, sdAuto = 0;
  function sdItem(list, t) { var it = t && t.closest && t.closest('[data-k]'); if (!it || !list.contains(it)) return null; while (it.parentNode !== list) it = it.parentNode; return it.dataset.k ? it : null; }
  function sdKids(list) { return Array.prototype.filter.call(list.children, function (c) { return c.dataset.k; }); }
  function sdScroller(list) { for (var e = list.parentNode; e && e !== document.body; e = e.parentNode) { var oy = getComputedStyle(e).overflowY; if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 2) return e; } return null; }
  function sdStart() {
    var D = SD, r = D.el.getBoundingClientRect(), g = D.el.cloneNode(true);
    g.classList.add('sort-ghost'); g.classList.remove('lead'); g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    D.dx = D.x0 - r.left; D.dy = D.y0 - r.top; D.ghost = g; document.body.appendChild(g);
    D.el.classList.add('sort-lifted'); D.list.classList.add('sorting'); D.on = true;
    clearInterval(sdAuto);
    sdAuto = setInterval(function () {
      if (!SD || !SD.on) return;
      var sc = sdScroller(SD.list), top = sc ? sc.getBoundingClientRect().top : 0, bot = sc ? sc.getBoundingClientRect().bottom : window.innerHeight, v = SD.y < top + 60 ? -14 : SD.y > bot - 60 ? 14 : 0;
      if (v) { if (sc) sc.scrollTop += v; else window.scrollBy(0, v); sdMove(SD.x, SD.y); }
    }, 30);
  }
  function sdMove(x, y) {
    var D = SD; D.x = x; D.y = y;
    D.ghost.style.left = (x - D.dx) + 'px'; D.ghost.style.top = (y - D.dy) + 'px';
    var el = document.elementFromPoint(x, y), t = el && sdItem(D.list, el), L = sdKids(D.list);
    D.to = t ? L.indexOf(t) : -1;
    L.forEach(function (c, k) { c.classList.toggle('sort-to', k === D.to && D.to !== D.from); });
  }
  function sdEnd(commit) {
    if (!SD) return; var d = SD; SD = null; clearTimeout(d.timer); clearInterval(sdAuto); if (!d.on) return;
    d.ghost.remove(); d.el.classList.remove('sort-lifted'); d.list.classList.remove('sorting');
    var L = sdKids(d.list); L.forEach(function (c) { c.classList.remove('sort-to'); });
    d.list._justSorted = Date.now();
    if (commit && d.to >= 0 && d.to !== d.from && L[d.to]) {
      var keys = L.map(function (c) { return c.dataset.k; }), k = keys.splice(d.from, 1)[0]; keys.splice(d.to, 0, k);
      var ref = L[d.to]; if (d.to > d.from) d.list.insertBefore(d.el, ref.nextSibling); else d.list.insertBefore(d.el, ref);
      d.done(keys);
    }
  }
  window.addEventListener('pointermove', function (e) {
    if (!SD) return;
    if (!SD.on) {
      if (Math.abs(e.clientX - SD.x0) + Math.abs(e.clientY - SD.y0) <= 6) return;
      if (SD.touch) { clearTimeout(SD.timer); SD = null; return; }   // 触屏没长按就移动：当成滚动
      sdStart();
    }
    e.preventDefault(); sdMove(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { sdEnd(true); });
  window.addEventListener('pointercancel', function () { sdEnd(false); });
  document.addEventListener('touchmove', function (e) { if (SD && SD.on && e.cancelable) e.preventDefault(); }, { passive: false });
  function makeSortable(list, done) {
    if (!list || list._sortable) return; list._sortable = true;
    list.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || SD) return;
      var it = sdItem(list, e.target); if (!it) return;
      SD = { list: list, done: done, el: it, from: sdKids(list).indexOf(it), to: -1, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', on: false };
      if (SD.touch) SD.timer = setTimeout(function () { if (SD && !SD.on) { sdStart(); sdMove(SD.x0, SD.y0); } }, 280);
    });
    list.addEventListener('contextmenu', function (e) { if (SD) e.preventDefault(); });   // 长按不弹系统菜单
    list.addEventListener('click', function (e) { if (list._justSorted && Date.now() - list._justSorted < 300) { e.stopPropagation(); e.preventDefault(); } }, true);   // 拖完松手不触发点击
  }
  // 按实际立绘识别进化阶段，兼容保留低阶形态、异色和战斗换形；不按等级猜测。
  function battleFormScale(sd) {
    if (sd.id === 'yellowear') return .72;
    var s = SPMAP[sd.id], last = s && s.evo ? s.evo.length - 1 : 0;
    if (!last) return 1;
    var src = sd.img || SPRITES[sd.id];
    for (var i = 0; i < last; i++) {
      var key = sd.id + '_s' + (i + 1), variants = [PRE_SPRITES[key]];
      if (typeof SHINY_SPRITES !== 'undefined') variants.push(SHINY_SPRITES[key], SHINY_SPRITES[key + '_2']);
      if (typeof FORM_FX_SPRITES !== 'undefined' && FORM_FX_SPRITES[key]) variants = variants.concat(Object.values(FORM_FX_SPRITES[key]));
      if (src && variants.indexOf(src) >= 0) return last === 1 ? .8 : .72 + .28 * i / last;
    }
    return 1;
  }
  function entryCountHTML(team, watching) {
    var alive = team.filter(function (m) { return !m.fainted; }).length;
    return '<div class="row1" aria-hidden="true"><span class="pn">&nbsp;</span></div><div class="hpbar" aria-hidden="true" style="visibility:hidden"></div>' +
      '<div class="hprow"><span></span><span class="pips" role="img" aria-label="精灵总数' + team.length + '，存活' + alive + '">' + team.map(function (m) {
        return '<span' + (m.fainted ? ' class="dead"' : '') + ' title="' + (m.fainted ? '已倒下' : '尚可出战') + '"></span>';
      }).join('') + '</span></div>' + (watching ? '<div class="chips"></div>' : '');
  }
  window.HSUI = { entryCountHTML: entryCountHTML, sortable: makeSortable, itemIcon: itemIcon, battleFormScale: battleFormScale, big: function (sid, i, trigger) { openLightbox(SPMAP[sid], i, trigger); }, esc: esc, tchip: tchip, tchips: tchips, atkTip: function (t) { return atkTip(t); } };
  HSUI.battleStatuses = fieldStatuses;
  HSUI.battleFloat = fieldFloat;
  HSUI.battleBackground = paintField;
  // 技能属性标签：显示这个属性打别人时克制谁、被谁抵抗
  function atkTip(t) {
    var all = Object.keys(TYPE_COLOR), up = [], dn = [];
    all.forEach(function (d) { var e = eff(t, d); if (e > 1) up.push([d, e]); else if (e < 1) dn.push([d, e]); });
    function list(a) { return a.length ? a.map(function (d) { return tchip(d[0]) + '<span class="tx ' + (d[1] > 1 ? 'hi' : 'lo') + '">×' + d[1] + '</span>'; }).join('') : '<span class="tn">无</span>'; }
    return '<span class="tt" tabindex="0">' + tchip(t) + '<span class="tip tip-type" role="tooltip"><b>' + t + '系技能</b>' +
      '<span class="trow"><span class="tl">克制（伤害翻倍）</span><span class="tv">' + list(up) + '</span></span>' +
      '<span class="trow"><span class="tl">被抵抗或无效</span><span class="tv">' + list(dn) + '</span></span>' +
      '<span class="tsep">双属性：一项非中性时折中，两项均非中性时相乘。含免疫且另一项不免疫时，免疫项按×0.25相乘；单属性或两项均免疫仍为×0。</span></span></span>';
  }
  function mult(x) { return '×' + (Math.round(x * 1000) / 1000); }
  // 战斗中属性标签的悬停提示：进攻克制、防守弱点/抗性、对当前对手的倍率
  function typeTips(sd, opp) {
    if (sd.concealed) return '';
    if (opp.concealed) return sd.types.map(tchip).join('');
    var all = Object.keys(TYPE_COLOR);
    var weak = [], resist = [];
    all.forEach(function (a) { var e = effT(a, sd.types); if (e > 1) weak.push([a, e]); else if (e < 1) resist.push([a, e]); });
    function list(arr) { return arr.length ? arr.map(function (x) { return tchip(x[0]) + '<span class="tx">' + mult(x[1]) + '</span>'; }).join('') : '<span class="tn">无</span>'; }
    return sd.types.map(function (t) {
      var up = [], dn = [];
      all.forEach(function (d) { var e = eff(t, d); if (e > 1) up.push([d, e]); else if (e < 1) dn.push([d, e]); });
      var vs = effT(t, opp.types), back = 1;
      opp.types.forEach(function (ot) { back = Math.max(back, effT(ot, sd.types)); });
      var backMin = Math.min.apply(null, opp.types.map(function (ot) { return effT(ot, sd.types); }));
      return '<span class="tt" tabindex="0">' + tchip(t) + '<span class="tip tip-type" role="tooltip">' +
        '<b>' + t + '系</b>' +
        '<span class="trow"><span class="tl">进攻 · 克制</span><span class="tv">' + list(up) + '</span></span>' +
        '<span class="trow"><span class="tl">进攻 · 被抵抗</span><span class="tv">' + list(dn) + '</span></span>' +
        '<span class="tsep">防守（' + sd.name + ' · ' + sd.types.join('/') + '）</span>' +
        '<span class="trow"><span class="tl">怕这些攻击</span><span class="tv">' + list(weak) + '</span></span>' +
        '<span class="trow"><span class="tl">抗这些攻击</span><span class="tv">' + list(resist) + '</span></span>' +
        '<span class="tsep">对当前对手 ' + opp.name + '</span>' +
        '<span class="trow"><span class="tl">' + t + '系技能打它</span><span class="tv"><span class="tx ' + (vs > 1 ? 'hi' : vs < 1 ? 'lo' : '') + '">' + mult(vs) + '</span></span></span>' +
        '<span class="trow"><span class="tl">它的本系打你</span><span class="tv">' + opp.types.map(function (ot) { var x = effT(ot, sd.types); return tchip(ot) + '<span class="tx ' + (x > 1 ? 'hi' : x < 1 ? 'lo' : '') + '">' + mult(x) + '</span>'; }).join('') + '</span></span>' +
        '</span></span>';
    }).join('');
  }
  function rankOn() { return !!(app.S && app.S.mode === 'rank'); }
  var rankRosterDialog = null;
  function closeRankRoster(focus) {
    if (!rankRosterDialog) return;
    var d = rankRosterDialog; rankRosterDialog = null; d.remove();
    if (focus && !$('btn-foe-team').hidden) $('btn-foe-team').focus({ preventScroll: true });
  }
  function openRankRoster() {
    if (!rankOn() || rankRosterDialog) return;
    var roster = app.S.rankRoster || [];
    if (!roster.length) return;
    var d = document.createElement('div'); d.id = 'rank-roster-dialog'; d.className = 'rank-roster-dialog';
    d.innerHTML = '<section class="rank-roster-box" role="dialog" aria-modal="true" aria-labelledby="rank-roster-title"><header><div><small>平衡排位</small><h2 id="rank-roster-title">对方携带的精灵</h2></div><button type="button" class="btn ghost" data-roster-close aria-label="关闭对方精灵面板">×</button></header><ol class="rank-roster-grid">' + roster.map(function (m) {
      return '<li><img src="' + esc(m.img || SPRITES[m.id] || '') + '" alt=""><b>' + esc(m.name) + '</b><span>' + m.types.map(tchip).join('') + '</span></li>';
    }).join('') + '</ol><footer><span class="hint">局内可点击「对方精灵」再次查看</span><button type="button" class="btn primary" data-roster-close>继续对战</button></footer></section>';
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-roster-close]')) closeRankRoster(true); });
    rankRosterDialog = d; document.body.appendChild(d); d.querySelector('[data-roster-close]').focus({ preventScroll: true });
  }
  function initRankRoster() {
    closeRankRoster(false); $('btn-foe-team').hidden = !rankOn();
    if (rankOn()) { if (!app.S.rankRoster) app.S.rankRoster = battleTeamRoster(app.S, 1); openRankRoster(); }
  }
  $('btn-foe-team').addEventListener('click', openRankRoster);
  document.addEventListener('keydown', function (e) {
    if (!rankRosterDialog) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeRankRoster(true); }
    else if (/^[1-4]$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === 'Tab') {
      var buttons = rankRosterDialog.querySelectorAll('button'), first = buttons[0], last = buttons[buttons.length - 1];
      if (!rankRosterDialog.contains(document.activeElement) || e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      e.stopImmediatePropagation();
    }
  }, true);

  function statTip(sd, hidden) {
    if (sd.id === 'rosette') return '<span class="chip sc lvc" tabindex="0">LV' + (sd.lv || 80) + '<span class="tip" role="tooltip"><b>' + esc(sd.name) + ' · 能力值</b>？？？</span></span>';   // 玫瑰星云（2026-10-31）：能力值不公开
    if (hidden) return '<span class="chip sc lvc" tabindex="0">LV ??<span class="tip" role="tooltip"><b>' + esc(sd.name) + ' · 能力值未知</b>平衡排位中不公开对手的具体能力值。<span class="tipx">' + rankFull(app.S.rankAt, app.S.rankDv) + '段位的对手能力值 ×' + (app.S.ai && app.S.ai.mult || rankAI(app.S.rankAt, 0, app.S.rankDv).mult) + '</span></span></span>';
    var rows = sd.stats.map(function (r) {
      var stg = r.st ? '<span class="sg ' + (r.st > 0 ? 'up' : 'dn') + '">' + (r.st > 0 ? '+' : '') + r.st + '</span>' : '';
      var sub = r.raw != null && r.st ? '<span class="sr">原 ' + r.raw + '</span>' : (r.base != null ? '<span class="sr">种族 ' + r.base + '</span>' : '');
      return '<span class="srow"><span class="sk">' + r.k + '</span><span class="sv">' + esc(r.v) + stg + sub + '</span>' +
        (r.note ? '<span class="sn">' + esc(r.note) + '</span>' : '') + '</span>';
    }).join('');
    return '<span class="chip sc lvc" tabindex="0">' + (sd.lvq ? 'LV.??' : 'LV' + (sd.lv || 100)) + '<span class="tip tip-stat" role="tooltip"><b>' + esc(sd.name) + ' · 当前能力值</b>' + rows + '</span></span>';
  }
  function total(s) { var n = 0; for (var k in s.base) n += s.base[k]; return n; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, app.fast ? ms * 0.35 : ms); }); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------------- 选精灵界面 ---------------- */
  function renderDraft() {
    var d = ensureDraft(), el = $('draft');
    if (!d.opts) { el.innerHTML = '<p class="draft-lead">正在抽取本局的两套阵容……</p>'; return; }
    el.innerHTML = '<p class="draft-lead">系统为本局随机给出两套阵容，两套的综合实力相当。请选择其中一套出战，选定后不可更换。</p><div class="draft-opts">' +
      d.opts.map(function (team, k) {
        return '<div class="dopt"><div class="dopt-head"><b>阵容 ' + 'AB'[k] + '</b><button type="button" class="btn primary" data-pick="' + k + '">选择阵容 ' + 'AB'[k] + '</button></div><ol class="dopt-row">' +
          team.map(function (id) { var s = SPMAP[id]; return '<li><button type="button" class="dmon" data-id="' + id + '"><img src="' + SPRITES[id] + '" alt=""><span class="nm">' + s.name + '</span><span class="tc">' + tchips(s.types) + '</span></button></li>'; }).join('') +
          '</ol></div>';
      }).join('') + '</div>';
  }
  function renderBag() {
    var own = ownSandbox(), rank = app.mode === 'rank', d = rank ? ensureDraft() : null, drafting = rank && d.pick == null, tr = training();
    $('draft').hidden = !drafting; $('trainset').hidden = !tr; $('bag').hidden = drafting; $('btn-random').hidden = rank || own || tr;
    $('bag-title').textContent = tr ? '训练精灵' : own ? '自己的出战背包' : rank ? '本局出战阵容' : '出战阵容';
    $('bag-hint').textContent = own ? '沿用自己的等级与技能' : '点击精灵配置技能，排在第1位的为首发';
    if (drafting) { renderDraft(); $('bag').innerHTML = ''; $('bag-msg').textContent = '先选择一套本局阵容'; $('btn-start').disabled = true; $('btn-start').textContent = '开始平衡排位'; return; }
    if (tr) renderTrain();
    var ids = tr ? [app.sel] : own ? ownTeam().map(function (m) { return m.sid; }) : B(), count = tr ? 1 : 5, html = '';
    for (var i = 0; i < count; i++) {
      var id = ids[i], m = own && ownTeam()[i];
      if (id) {
        var sp = SPMAP[id], f = m ? ACC.form(m) : { img: SPRITES[id], name: sp.name }, n = m ? ACC.battleMon(HSACC.acc(), m).moves.length : app.loadout[id].length;
        html += '<li><button type="button" class="slot filled" ' + (own ? 'data-arena-own="' + m.u + '"' : 'data-id="' + id + '"') + '>' +
          (!tr && i === 0 ? '<span class="lead">首发</span>' : '') + '<img src="' + f.img + '" alt=""><span class="nm">' + esc(f.name) + '</span>' +
          '<small class="slot-note">' + (m ? 'LV' + m.lv : n + '/4 技能') + '</small></button></li>';
      } else html += '<li><button type="button" class="slot empty-slot" data-arena-add' + (own || rank ? ' disabled' : '') + '><span class="empty-plus">＋</span><span>' + (own ? '空位' : '添加精灵') + '</span></button></li>';
    }
    $('bag').innerHTML = html;
    var bad = !own && ids.filter(function (id) { return app.loadout[id].length !== 4; }), blocked = !ids.length || bad && bad.length || rank && ids.length !== 5;
    $('bag-msg').textContent = !ids.length ? '请先配置出战精灵' : bad && bad.length ? SPMAP[bad[0]].name + '还需选满4个技能' : tr ? 'LV' + app.train.lv + ' · 木桩双防种族值 ' + app.train.def : '已选 ' + ids.length + ' 只 · 准备就绪';
    $('bag-msg').className = 'hint' + (blocked ? ' red' : ''); $('btn-start').disabled = !!blocked;
    $('btn-start').textContent = tr ? '开始训练' : rank ? '开始平衡排位' : own ? '使用自己的背包出战' : '开始对战';
  }
  var lightboxTrigger = null;
  function openLightbox(s, i, trigger) {
    var lb = $('lightbox'), e = s.evo[i];
    var img = formImg(s, i);
    var name = isFin(s, i) ? s.name : (e.n || '（名字没拍到）');
    $('lb-img').src = img; $('lb-img').alt = name.replace('?', '');
    $('lb-cap').textContent = name.replace('?', '') + (name.slice(-1) === '?' ? '（字迹没看清）' : '') + ' · ' + stageLabel(s, i) + ' · ' + (i === 0 ? 'LV1 起' : 'LV' + e.lv + ' 进化');
    if (e.d) $('lb-cap').textContent = (e.no ? 'No.' + e.no + ' ' : '') + $('lb-cap').textContent + '　' + e.d;
    lb.dataset.sid = s.id; lb.dataset.i = i;
    if (!lb.hidden) return;
    lightboxTrigger = trigger || document.activeElement;
    lb.hidden = false;
    if (lb.showModal) lb.showModal(); else lb.setAttribute('open', '');
    $('lb-close').focus({ preventScroll: true });
  }
  function closeLightbox() {
    var lb = $('lightbox');
    if (lb.close) lb.close(); else lb.removeAttribute('open');
    lb.hidden = true;
    if (lightboxTrigger && lightboxTrigger.isConnected) lightboxTrigger.focus({ preventScroll: true });
    lightboxTrigger = null;
  }
  function renderBuilder() { renderBag(); if (window.HSARENA) HSARENA.sync(); }


  function quickBag(e) {
    if (app.mode === 'rank' || training()) return false;
    var r = e.target.closest('[data-rm]'), a = e.target.closest('[data-add]');
    if (r) { var i = B().indexOf(r.dataset.rm); if (i >= 0) B().splice(i, 1); }
    else if (a) { if (B().length < 5 && B().indexOf(a.dataset.add) < 0) B().push(a.dataset.add); }
    else return false;
    renderBuilder(); return true;
  }
  /* 拖动调整背包顺序（鼠标直接拖；触屏长按后拖） */
  var drag = null, dragJustEnded = false;
  function slotAt(x, y) {
    var el = document.elementFromPoint(x, y), li = el && el.closest('#bag li');
    if (!li) return -1;
    var lis = [].slice.call($('bag').children), i = lis.indexOf(li);
    return Math.min(i, B().length - 1);
  }
  function dragStart() {
    var r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
    g.classList.add('drag-ghost'); g.classList.remove('sel'); var q = g.querySelector('.qx'); if (q) q.remove();
    g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    drag.dx = drag.x0 - r.left; drag.dy = drag.y0 - r.top; drag.ghost = g; document.body.appendChild(g);
    drag.el.classList.add('lifted'); $('bag').classList.add('dragging'); drag.on = true;
  }
  function dragMove(x, y) {
    drag.ghost.style.left = (x - drag.dx) + 'px'; drag.ghost.style.top = (y - drag.dy) + 'px';
    var t = slotAt(x, y); drag.to = t;
    [].forEach.call($('bag').querySelectorAll('.slot'), function (el, i) { el.classList.toggle('drop-to', i === t && t !== drag.from); });
  }
  function dragEnd(commit) {
    if (!drag) return;
    var d = drag; drag = null; clearTimeout(d.timer);
    if (!d.on) return;
    d.ghost.remove(); $('bag').classList.remove('dragging');
    dragJustEnded = true; setTimeout(function () { dragJustEnded = false; }, 0);
    if (commit && d.to >= 0 && d.to !== d.from) {
      var bb = B(), id = bb.splice(d.from, 1)[0]; bb.splice(d.to, 0, id);
      if (app.mode === 'rank') saveDraft();
    }
    renderBuilder();
  }
  $('bag').addEventListener('pointerdown', function (e) {
    if (training() || ownSandbox() || e.button > 0 || e.target.closest('.qx')) return;
    var sl = e.target.closest('.slot.filled'); if (!sl) return;
    var lis = [].slice.call($('bag').children);
    drag = { el: sl, id: sl.dataset.id, from: lis.indexOf(sl.parentNode), to: -1, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', on: false };
    if (drag.touch) drag.timer = setTimeout(function () { if (drag && !drag.on) { dragStart(); dragMove(drag.x0, drag.y0); if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) {} } }, 280);
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.on) {
      var far = Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 6;
      if (!far) return;
      if (drag.touch) { clearTimeout(drag.timer); drag = null; return; }   // 触屏没长按就移动 = 正常滚动
      dragStart();
    }
    dragMove(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function () { dragEnd(true); });
  window.addEventListener('pointercancel', function () { dragEnd(false); });
  document.addEventListener('touchmove', function (e) { if (drag && drag.on) e.preventDefault(); }, { passive: false });
  $('bag').addEventListener('contextmenu', function (e) { if (drag) e.preventDefault(); });
  $('bag').addEventListener('click', function (e) { if (dragJustEnded) { e.stopPropagation(); return; } if (quickBag(e)) return; var b = e.target.closest('[data-id]'); if (b) { app.sel = b.dataset.id; if (window.HSARENA) HSARENA.skills(app.sel); } });
  function flashMsg(t) { $('bag-msg').textContent = t; $('bag-msg').className = 'hint red'; }
  $('lb-close').addEventListener('click', closeLightbox);
  $('lightbox').addEventListener('click', function (e) { if (e.target.id === 'lightbox') closeLightbox(); });
  $('lightbox').addEventListener('cancel', function (e) { e.preventDefault(); closeLightbox(); });
  function lbStep(d) { var lb = $('lightbox'), s = SPMAP[lb.dataset.sid], n = s.evo ? s.evo.length : 1, i = (+lb.dataset.i + d + n) % n; openLightbox(s, i); }
  $('lb-prev').addEventListener('click', function () { lbStep(-1); });
  $('lb-next').addEventListener('click', function () { lbStep(1); });
  $('lightbox').addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') closeLightbox(); else if (e.key === 'ArrowLeft') lbStep(-1); else if (e.key === 'ArrowRight') lbStep(1);
  });
  $('draft').addEventListener('click', function (e) {
    var pk = e.target.closest('[data-pick]');
    if (pk) { var d = ensureDraft(); if (!d.opts) return; d.pick = +pk.dataset.pick; d.order = d.opts[d.pick].slice(); saveDraft(); app.sel = d.order[0]; renderBuilder(); return; }
    var m = e.target.closest('[data-id]'); if (m && window.HSARENA) HSARENA.skills(m.dataset.id);
  });
  $('btn-random').addEventListener('click', function () { app.bag = shuffle(WIKI_SP.map(function (s) { return s.id; })).slice(0, 5); app.sel = app.bag[0]; renderBuilder(); });
  $('btn-start').addEventListener('click', function () { startBattle(); });

  /* ---------------- 对战界面 ---------------- */
  // 战斗背景音乐（见 audio.js）
  function bgm(k, then) { if (window.HSAUDIO) HSAUDIO.play(k, then); }
  function bgmStop(ms) { if (window.HSAUDIO) HSAUDIO.stop(ms); }
  /* ---------- 观战转播：对战画面（战况快照、战斗记录、动画提示）攒一小会儿发给服务器，由服务器转给观众（见 social.js）---------- */
  var CAST = { on: false, head: null, snap: null, log: [], fx: [], timer: null, all: [] }, caster = null;
  function castLabel() {
    var S = app.S; if (!S) return '对战';
    if (pvp) return pvp.brawl ? '精灵大乱斗' : /争霸赛/.test(pvp.label || '') ? pvp.label : '切磋 · ' + (pvp.label || pvp.mode + 'v' + pvp.mode);
    if (S.training) return '竞技对战 · 训练';
    if (S.wild) return '野外 · ' + (S.wild.where || '');
    if (S.story) { var a0 = S.sides[1].team[0]; return S.story.foe === 'BOSS' ? 'BOSS战 · ' + (a0.nick || SPMAP[a0.id].name) + (S.story.diff ? '（' + S.story.diff + '）' : '') : '对战 · ' + S.story.foe; }
    return S.mode === 'rank' ? '竞技对战 · 平衡排位 · ' + rankFull(S.rankAt, S.rankDv) : '竞技对战 · 沙盒';
  }
  function castFoe() { var S = app.S; return pvp ? pvp.foe : S.training ? '训练木桩' : S.wild ? '野生精灵' : S.story ? S.story.foe : '电脑'; }
  // 发出去的快照去掉能力值明细；排位阵容公开，换场期间仍保留当前出战信息的遮罩。
  function castSnap(sn) {
    var hide = rankOn();
    return { turn: sn.turn, sides: sn.sides.map(function (sd, i) {
      return { previous: sd.previous ? Object.assign({}, sd.previous, { lv: hide && i === 1 ? null : sd.previous.lv, stats: [] }) : null, concealed: !!sd.concealed, id: sd.id, name: sd.name, img: sd.img, types: sd.types, lv: hide && i === 1 ? null : sd.lv, lvq: sd.lvq, dummy: sd.dummy, ability: { n: sd.ability.n, d: sd.ability.d }, hp: sd.hp, maxhp: sd.maxhp, bars: sd.bars, fainted: sd.fainted,
        chips: sd.chips.map(function (c) { return { k: c.k, t: c.t, h: c.h, d: c.d }; }),
        team: sd.team.map(function (t) { var u = sd.concealed; return { id: u ? null : t.id, nick: u ? null : t.nick, fainted: t.fainted, active: t.active }; }) };
    }) };
  }
  function castBegin() {
    CAST.on = true; CAST.snap = null; CAST.log = []; CAST.fx = []; CAST.all = [];
    var S = app.S, field = $('field');
    CAST.head = { label: castLabel(), foe: castFoe(), bg: field.dataset.bg, corrupt: field.classList.contains('miasma-bg'),
      turnLimit: S.worldBoss ? S.worldBoss.limit : S.training || S.noLimit ? 0 : MAX_TURNS };
    if (caster) caster('start', { head: CAST.head });
    castViewers(0, []);
  }
  function castQueue() { if (CAST.on && !CAST.timer) CAST.timer = setTimeout(castFlush, 250); }
  function castFlush() {
    clearTimeout(CAST.timer); CAST.timer = null;
    if (!CAST.on || (!CAST.snap && !CAST.log.length && !CAST.fx.length)) return;
    if (caster) caster('f', { snap: CAST.snap, log: CAST.log, fx: CAST.fx });
    CAST.snap = null; CAST.log = []; CAST.fx = [];
  }
  function castEnd(title, sub) {
    if (!CAST.on) return;
    castFlush(); CAST.on = false;
    if (caster) caster('end', { title: title, sub: sub });
    $('field').querySelectorAll('.spectator-emotes').forEach(function (el) { el.remove(); });
    castViewers(0, []); $('btn-invite').hidden = true; $('btn-emote').hidden = true; var ep = $('emote-pop'); if (ep) ep.hidden = true;
  }
  function castFx(o) {
    if (o.a !== 'bomb' && window.HSAUDIO && HSAUDIO.battleFx) HSAUDIO.battleFx(o);
    if (CAST.on) { CAST.fx.push(o); castQueue(); }
  }
  // 有几个人在看
  var castNames = [];
  function castViewers(n, names) {
    var el = $('cast-n'); if (!el) return;
    castNames = names || [];
    el.hidden = !n || !CAST.on; el.textContent = n ? '👁 ' + n : '';
    el.title = n ? n + ' 人观战中，点击查看是谁' : '';
    var pop = $('cast-pop'); if (pop && !pop.hidden) drawCastPop();
    if (!n && pop) pop.hidden = true;
  }
  function drawCastPop() { var pop = $('cast-pop'); pop.innerHTML = '<b>' + castNames.length + ' 人观战中</b>' + (castNames.length ? '<ul>' + castNames.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : ''); }
  $('cast-n').addEventListener('click', function (e) { e.stopPropagation(); var pop = $('cast-pop'); pop.hidden = !pop.hidden; if (!pop.hidden) drawCastPop(); });
  document.addEventListener('click', function () { var pop = $('cast-pop'); if (pop) pop.hidden = true; });
  var battleLoad = null, battleRequest = false;
  var PVE_VS_LABELS = { story: '剧情对战', wild: '野外对战', boss: 'BOSS挑战', weekly: '日常挑战', ewk: '日常挑战',
    chal: '星球关卡', tower: '先驱之塔', endless: '无尽作战', mm: '明明教官的试炼', cumber: '坎伯兰星保卫战',
    npc: '剧情角色切磋', shipSpar: '舰内切磋', portCumber:'鄂州港切磋', yiniao: '食堂夜间挑战', tea: '茶室挑战', christmasKnight: '圣诞仙境', highland: '高地之王', rank: '平衡排位', sandbox: '沙盒对战' };
  var PVE_VS_CHARACTERS = {
    'Threego': { img: CHARS.threego, facesLeft: true },
    '辰爷': { img: CHARS.cy },
    '一鸟': { img: CHARS.yiniao },
    'Cumber': { img:CHARS.cumber },
    'Dr.黄': { img: CHARS.drh, facesLeft: true },
    'Bttp': { img: CHARS.bttp },
    'Vanber': { img: CHARS.vanber, facesLeft:true },
    '明明教官': { img: CHARS.mm, facesLeft:true, placeholder:true },
    'Jager 上尉': { img: CHARS.jg }
  };
  function pveVersus(S, bg, opt) {
    var acc = window.HSACC && HSACC.acc(), lead = S.sides[1].team[S.sides[1].active];
    var declared = opt.foe || '', trainer = Object.prototype.hasOwnProperty.call(PVE_VS_CHARACTERS, declared) && PVE_VS_CHARACTERS[declared];
    var hidden = !lead || lead.concealed || (S.hiddenEntry && S.hiddenEntry[1]) || /^[？?]+$/.test(lead.nick || '') || /^[？?]+$/.test(declared);
    var wild = opt.wild || S.wild, name = !hidden && (lead.nick || sp(lead).name);
    var venue = declared && declared !== name && declared !== 'BOSS' && !/^[？?]+$/.test(declared) ? declared : '';
    var level = name && !S.training && opt.kind !== 'rank' && (lead.lvq ? 'LV?' : lead.lv ? 'LV' + lead.lv : '');
    var label = S.training ? '对战训练' : PVE_VS_LABELS[opt.kind] || (wild ? '野外对战' : declared === 'BOSS' ? 'BOSS挑战' : '剧情对战');
    var foe = {
      name: trainer ? declared : S.training ? '训练木桩' : name || venue || '神秘对手',
      img: trainer ? trainer.img : !hidden && (liveImg(lead) || SPRITES[lead.id]),
      facesLeft: trainer && trainer.facesLeft,
      detail: (trainer ? [trainer.placeholder && '占位立绘', name, level] : [level, name && venue, opt.diff]).filter(Boolean).join(' · '),
      types: !trainer && name && lead.id !== 'dummy' ? typesOf(lead) : []
    };
    var player = { name: acc && acc.name, gender: acc && acc.gender, outfit: acc ? WARDROBE.outfit(acc) : {}, title: acc && acc.title, rankInfo: acc && app.rank };
    return HSVERSUS.create(player, foe, label, bg, true);
  }
  function prepareBattle(S, bg, opt, open) {
    var sources = [bg], variants = FORM_FX_SPRITES || {}, closeIntro;
    var intro = !opt.pvp && !opt.resume ? pveVersus(S, bg, opt) : null;
    if (intro) LOADER.images(Array.from(intro.querySelectorAll('img[src]'), function (img) { return img.getAttribute('src'); }), null, function () {});
    S.sides.forEach(function (sd) {
      sd.team.forEach(function (t) {
        var src = t.img || SPRITES[t.id];
        sources.push(src, liveImg(t));
        if (t.boss) sources.push(AWAKE_SPRITES[t.id]);
        Object.keys(variants).forEach(function (k) {
          if (src && (PRE_SPRITES[k] === src || SPRITES[k] === src)) {
            var V = variants[k];
            sources.push(V.full, V.dark, V.atk, V.def, V.rainbow);
            if (opt.corrupt || S.env === 'miasma') sources.push(t.shiny === 2 ? V.miasmaShiny2 || V.miasma : t.shiny ? V.miasmaShiny || V.miasma : V.miasma);
          }
        });
        if (t.id === 'rosette') sources.push('images/cg/nebula_reveal.webp');
        if ((t.moves || []).some(function (m) { return m.n === '雪人替身'; })) sources.push(PRE_SPRITES.cooper_s2, SPRITES.cooper);
        if (HSFX.on()) (t.moves || []).forEach(function (m) {
          var fx = HSFX.moveAssets(m.n); if (fx) sources.push.apply(sources, fx);
        });
      });
    });
    (S.rankRoster || []).forEach(function (m) { sources.push(m.img || SPRITES[m.id]); });
    (opt.pre || []).forEach(function (event) {
      if (event.snap) event.snap.sides.forEach(function (sd) { if (!sd.concealed) sources.push(sd.img || SPRITES[sd.id]); });
    });
    if (opt.pvp) {
      EMOTES.forEach(function (emote) { sources.push(emote.img); });
      if (HSFX.on()) sources.push.apply(sources, HSFX.skillAssets);
    }
    var items = opt.items || S.items;
    if (items) {
      var tmpl = document.createElement('template');
      tmpl.innerHTML = (S.endless ? Object.keys(items).filter(function (k) { return ITEMS[k]; }) : ITEM_ORDER).map(itemIcon).join('');
      tmpl.content.querySelectorAll('img[src]').forEach(function (img) { sources.push(img.getAttribute('src')); });
    }
    if (window.HSACC) HSACC.cancelDestinationLoad();
    function ready() { battleLoad = null; open(); }
    var cancel = LOADER.prepare(sources, { host:document.querySelector('.sheet'), message:'正在布置战场～', loader:opt.loader, from:0.72 },
      function () { if (intro) closeIntro = HSVERSUS.show(intro, 3200, ready); else ready(); });
    battleLoad = function () { cancel(); if (closeIntro) closeIntro(); battleLoad = null; };
    return battleLoad;
  }
  function startTraining() {
    var id = app.sel, S = newTraining({ id: id, moves: app.loadout[id].slice() }, app.train.lv, app.train.def);
    prepareBattle(S, null, {}, function () { showTraining(id, S); });
  }
  function showTraining(id, S) {
    setFieldBg(null); bgm('pvp');
    app.S = S;
    app.screen = 'battle'; app.logHTML = ''; $('log').innerHTML = '';
    $('builder').hidden = true; $('battle').hidden = false; $('endcard').hidden = true;
    shownIds = [null, null]; castBegin();
    addLog('训练开始：【' + SPMAP[id].name + '】LV' + app.train.lv + ' 对阵木桩（双防种族值 ' + app.train.def + '）', 'turn');
    renderSnap(snap(app.S), true); renderStats();
    showTab('moves'); refreshCmd();
    HSVIEW.to({ top: 0, behavior: 'smooth' });
  }
  function renderStats() {
    var box = $('statsbox'), S = app.S; box.hidden = !(S && S.training); if (box.hidden) return;
    var L = S.training.log, tot = 0, max = 0, by = {}, order = [];
    L.forEach(function (x) { tot += x.amt; if (x.amt > max) max = x.amt; if (!by[x.src]) { by[x.src] = { n: 0, sum: 0, max: 0 }; order.push(x.src); } var b = by[x.src]; b.n++; b.sum += x.amt; b.max = Math.max(b.max, x.amt); });
    var turns = Math.max(0, S.turn - (S.training.t0 || 1)), nominal = act(S, 1).maxhp;
    $('sb-tiles').innerHTML = [['总伤害', tot], ['回合数', turns], ['平均每回合', turns ? Math.round(tot / turns) : 0], ['单次最高', max], ['折合木桩名义体力', nominal ? (tot / nominal).toFixed(2) + ' 管' : '—']]
      .map(function (x) { return '<div class="tile"><span>' + x[0] + '</span><b>' + x[1] + '</b></div>'; }).join('');
    order.sort(function (a, b) { return by[b].sum - by[a].sum; });
    $('sb-rows').innerHTML = order.length ? order.map(function (k) { var b = by[k], p = tot ? b.sum / tot : 0;
      return '<tr><td>' + esc(k) + '</td><td>' + b.n + '</td><td>' + b.sum + '</td><td>' + Math.round(b.sum / b.n) + '</td><td>' + b.max + '</td><td><span class="pbar"><i style="width:' + (p * 100).toFixed(1) + '%"></i></span>' + Math.round(p * 100) + '%</td></tr>'; }).join('')
      : '<tr><td colspan="6" class="hint">尚未造成伤害，选择一个技能开始训练</td></tr>';
  }
  $('btn-sreset').addEventListener('click', function () { if (!app.S || !app.S.training || busy) return; app.S.training.log = []; app.S.training.t0 = app.S.turn; addLog('伤害统计已清空', 'dmg'); renderStats(); });
  $('btn-dreset').addEventListener('click', function () {
    if (!app.S || !app.S.training || busy) return; var d = act(app.S, 1);
    d.stages = blankStages(); d.st = {}; d.tm = {}; d.fx = {}; d.perm = {};
    addLog('木桩状态已重置（能力等级、异常状态、持续效果全部清除）', 'dmg'); renderSnap(snap(app.S));
  });
  // 服务器结算的竞技对战（平衡排位、沙盒对战）
  function startBattleRemote() {
    var rank = app.mode === 'rank', ids = ownSandbox() ? ownTeam().map(function (m) { return m.sid; }) : B(); if (!ids.length) return;
    if (rank && (!app.draft || app.draft.pick == null)) return;
    var mv = {}; ids.forEach(function (id) { mv[id] = app.loadout[id].slice(); });
    var body = rank ? { op: 'start', kind: 'rank', args: { pick: app.draft.pick, order: ids, moves: mv } } : { op: 'start', kind: 'sandbox', args: { source: app.source, team: ids.map(function (id) { return { id: id, moves: mv[id] }; }) } };
    battleRequest = true;
    $('btn-start').disabled = true;
    var L = LOADER.show('正在进入对战系统～', { delay:0 }); L.to(0.7);
    CLOUD.pve(body).then(function (r) {
      battleRequest = false;
      if (!r || !r.ok) { $('btn-start').disabled = false; L.close(); $('bag-msg').textContent = (r && r.err) || '没能开始，请稍后再试。'; $('bag-msg').className = 'hint red'; if (r && r.draft) { app.draft = null; ensureDraft(); renderBuilder(); } return; }
      if (r.acc && window.HSACC && HSACC.adopt) HSACC.adopt(r.acc);
      if (r.keys) applyKeys(r.keys);
      prepareBattle(r.S, rank ? BG.rankArena : null, { loader:L, kind:rank ? 'rank' : 'sandbox', resume:r.resume }, function () { $('btn-start').disabled = false; go(r); });
    }, function () { battleRequest = false; $('btn-start').disabled = false; L.close(); });
    function go(r) {
      setFieldBg(rank ? BG.rankArena : null);
      bgm('pvp');
      remote = CLOUD.pve; rSeq = 0;
      srvEnd = function (e) { if (e.acc && window.HSACC && HSACC.adopt) HSACC.adopt(e.acc); if (e.keys) applyKeys(e.keys); if (app.S) { app.S.srvRep = e.rep || {}; if (e.rep && e.rep.x) app.S.rankApplied = e.rep.x; } };
      var S = r.S, a = S.sides[1].team;
      app.lastP = ids.map(function (id) { return { id: id, moves: mv[id] }; });
      app.S = S;
      app.screen = 'battle'; app.logHTML = ''; $('log').innerHTML = '';
      $('builder').hidden = true; $('battle').hidden = false; $('endcard').hidden = true;
      shownIds = [null, null]; castBegin();
      addLog('对手派出了【' + SPMAP[a[0].id].name + '】，你派出了【' + SPMAP[S.sides[0].team[0].id].name + '】！', '');
      if (rank) addLog('平衡排位 · ' + rankFull(app.rank.r, app.rank.dv) + '段位 · 可通过「对方精灵」查看阵容', 'turn');
      else { addLog('对手背包：' + a.map(function (x) { return SPMAP[x.id].name; }).join('、'), 'dmg'); a.forEach(function (x) { addLog('　' + SPMAP[x.id].name + '：' + x.moves.map(function (m) { return M[m.n].name; }).join('、'), 'dmg'); }); }
      renderSnap(snap(app.S), true);
      showTab('moves'); refreshCmd();
      HSVIEW.to({ top: 0, behavior: 'smooth' });
    }
  }
  function startBattle() {
    if (battleRequest || battleLoad) return;
    quitArmed = 0;
    if (training()) return startTraining();
    remote = null;
    if (srvOn()) return startBattleRemote();
    var p = ownSandbox() ? ownTeam().map(function (m) { return ACC.battleMon(HSACC.acc(), m); }) : B().map(function (id) { return { id: id, moves: app.loadout[id].slice() }; });
    var rank = app.mode === 'rank';
    var a = rank ? buildAITeam(app.rank.r, B(), app.rank.stars, app.rank.dv) : (function () { var ids = shuffle(WIKI_SP.map(function (s) { return s.id; })).slice(0, 5); return ids.map(function (id) { return { id: id, lv: ownSandbox() ? Math.round(ownTeam().reduce(function (n, m) { return n + m.lv; }, 0) / ownTeam().length) : undefined, moves: smartLoadout(id, 6, ids) }; }); })();
    var S = newBattle(p, a), bg = rank ? BG.rankArena : null;
    prepareBattle(S, bg, { kind:rank ? 'rank' : 'sandbox' }, function () { showLocalBattle(p, a, S, rank, bg); });
  }
  function showLocalBattle(p, a, S, rank, bg) {
    setFieldBg(bg); bgm('pvp');
    app.lastP = p; app.S = S;
    if (rank) { app.S.mode = 'rank'; app.S.rankRoster = battleTeamRoster(app.S, 1); app.S.rankAt = app.rank.r; app.S.rankDv = app.rank.dv; app.S.ai = rankAI(app.rank.r, app.rank.stars, app.rank.dv); app.draft.used = true; saveDraft(); }
    app.screen = 'battle'; app.logHTML = ''; $('log').innerHTML = '';
    $('builder').hidden = true; $('battle').hidden = false; $('endcard').hidden = true;
    shownIds = [null, null]; castBegin();
    addLog('对手派出了【' + SPMAP[a[0].id].name + '】，你派出了【' + SPMAP[p[0].id].name + '】！', '');
    if (rank) addLog('平衡排位 · ' + rankFull(app.rank.r, app.rank.dv) + '段位 · 可通过「对方精灵」查看阵容', 'turn');
    else { addLog('对手背包：' + a.map(function (x) { return SPMAP[x.id].name; }).join('、'), 'dmg'); a.forEach(function (x) { addLog('　' + SPMAP[x.id].name + '：' + x.moves.map(function (n) { return M[n].name; }).join('、'), 'dmg'); }); }
    renderSnap(snap(app.S), true);
    showTab('moves'); refreshCmd();
    HSVIEW.to({ top: 0, behavior: 'smooth' });
  }

  // 剧情对战（由星际探索调用）：opt = { p, a, foe, onEnd(result) }
  function setFieldBg(src, corrupt) {
    var f = $('field');
    f.dataset.bg = src || '';
    paintField(f, src, corrupt);
  }
  function paintField(f, src, corrupt) {
    var rank = !!src && src === BG.rankArena;
    f.classList.toggle('scene', !!src); f.classList.toggle('rank-scene', rank); f.classList.toggle('miasma-bg', !!corrupt);
    f.style.backgroundImage = src ? (rank ? '' : 'linear-gradient(rgba(251,250,243,.32), rgba(251,250,243,.18)), ') + 'url(' + src + ')' : '';
  }
  function startStory(opt) {
    if (opt.prepared) { showStoryBattle(opt); return; }
    opt.S = opt.S || newBattle(opt.p, opt.a);
    var bg = opt.bg || (opt.S.mode === 'rank' ? BG.rankArena : null);
    prepareBattle(opt.S, bg, { items:opt.items, corrupt:opt.corrupt || opt.env === 'miasma', pre:opt.preEvs, kind:opt.kind, resume:opt.resume, foe:opt.foe, diff:opt.diff, wild:opt.wild },
      function () { showStoryBattle(opt); });
  }
  function showStoryBattle(opt) {
    quitArmed = 0;
    setFieldBg(opt.bg || (opt.S && opt.S.mode === 'rank' ? BG.rankArena : null), opt.corrupt);
    // 战斗里一律放战斗曲：默认「寻常」，剧情可以指定专属曲（如第八段的变异玛西露姆用 dis-communication）。
    // FaceTheEnemy（遇敌曲）只在剧情对话里遇敌前后用来渲染气氛（剧本行 bgm: 'faceEnemyScene'），进入战斗后不再放（2026-10-17）
    bgm(opt.bgm || 'normal');
    // opt.remote：由服务器结算的对战（2026-10-24，先驱之塔）。opt.S 是服务器开好的对战，出招都交给 opt.remote(body) 发给服务器
    remote = opt.remote || null; rSeq = opt.seq || 0; srvEnd = opt.onSrvEnd || null;   // seq：断点续打时接着上次的请求编号
    app.S = opt.S; app.S.story = { foe: opt.foe, back: opt.back || null, diff: opt.diff || null };
    app.S.noLimit = true;   // 2026-10-24：所有 PVE（剧情、野外、BOSS、挑战、先驱之塔、茶室等）不限回合
    if (opt.items && !remote) app.S.items = opt.items;
    if (opt.env) app.S.env = opt.env;
    if (opt.wild) app.S.wild = opt.wild;
    if (opt.ai) app.S.ai = opt.ai;
    if (opt.ordered) app.S.ordered = true;   // 对方按顺序上场、不主动换人
    if (opt.bgmAt) app.S.bgmAt = opt.bgmAt;   // 对方第 N 只（从 0 数）上场时换战斗曲，如明明教官的试炼第三只换 MingFinalBattle1   // 电脑的操作水平（例如白银段位）
    storyEnd = opt.onEnd; itemUsed = opt.onItem || null; starOpt = opt.stars || null; starOpen = false;
    app.screen = 'battle'; app.logHTML = ''; $('log').innerHTML = '';
    $('builder').hidden = true; $('battle').hidden = false; $('endcard').hidden = true;
    shownIds = [null, null]; castBegin();
    var nn = function (x) { return x.nick || SPMAP[x.id].name; };
    if (remote) { opt.p = app.S.sides[0].team; opt.a = app.S.sides[1].team; }
    if (!opt.resume && !(app.S.hiddenEntry && app.S.hiddenEntry[1])) {
      if (opt.wild) { addLog('野生的【' + nn(opt.a[0]) + '】（LV' + opt.a[0].lv + '）出现了！你派出了【' + nn(opt.p[0]) + '】！', ''); addLog(opt.wild.where + ' · 野外对战', 'turn'); }
      else { addLog(opt.foe + '派出了【' + nn(opt.a[0]) + '】，你派出了【' + nn(opt.p[0]) + '】！', ''); addLog(opt.diff ? 'BOSS战 · ' + opt.diff : (PVE_VS_LABELS[opt.kind] || '剧情对战') + ' · ' + opt.foe, 'turn'); }
    }
    if (opt.env === 'miasma') addLog('这里弥漫着瘴气：每回合结束时，场上的精灵各获得 1 层瘴气（每层物攻、特攻 +5%，物防、特防 −5%）', 'bad');
    renderSnap(snap(app.S), true);
    showTab('moves'); refreshCmd();
    HSVIEW.to({ top: 0, behavior: 'smooth' });
    storyCuts = (opt.cuts || []).map(function (c) { return { hp: c.hp, lines: c.lines, done: false }; });
    if (opt.resume) {   // 剧情对战断点续打（2026-11-01）：接着上次的进度，已经播过的插话不再播
      var fr = app.S.sides[1].team[app.S.sides[1].active]; storyCuts.forEach(function (c) { if (fr && fr.hp <= c.hp) c.done = true; });
      addLog('接着上次的进度继续对战（第 ' + app.S.turn + ' 回合）', 'turn'); drawStars(); afterTurn(); return;
    }
    if (remote && opt.preEvs && opt.preEvs.length) prePlay(opt.preEvs); else if (opt.preStrike && !remote) preStrike();
    drawStars();
    if (app.S.sides[1].team.some(function (m) { return m.id === 'rosette'; })) nebulaReveal();   // 每次和玫瑰星云开战，先放「星云显现」（2026-11-01）
  }
  function nebulaReveal() {
    var d = document.createElement('div'), t0 = Date.now(); d.className = 'neb-reveal'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '星云显现');
    d.innerHTML = '<img src="images/cg/nebula_reveal.webp" alt="星云显现"><small>点击继续</small>';
    document.body.appendChild(d);
    var close = function () { if (!d.parentNode) return; d.classList.add('out'); setTimeout(function () { d.remove(); }, 450); };
    d.addEventListener('click', function () { if (Date.now() - t0 > 1200) close(); });
    setTimeout(close, 4200);
  }
  var storyEnd = null, itemUsed = null, storyCuts = [];
  /* ---------- 服务器结算的对战：出招发给服务器，播放服务器算好的这一回合 ---------- */
  var remote = null, rSeq = 0, srvEnd = null;
  async function rCall(body) {
    body.seq = ++rSeq;
    for (var k = 0; ; k++) {
      var r = await remote(body);
      if (r && r.ok) return r;
      if (r && r.net && k < 2) { var h = $('cmd-hint'); h.textContent = '网络不稳，正在重试……'; h.className = 'hint alert'; h.hidden = false; await wait(1500); continue; }
      if (r && r.net) rSeq--;   // 下次点击重发同一个请求：服务器要是已经结算过，会直接回上次的结果
      return r || { ok: false, err: '' };
    }
  }
  async function rApply(body) {
    var S0 = app.S; busy = true; refreshCmd();
    var r = await rCall(body);
    if (app.S !== S0) return;
    if (!r.ok) {
      busy = false;
      if (r.net) { addLog('网络不稳，这一步没有送到服务器，再点一次试试。', 'bad'); refreshCmd(); return; }
      if (r.recover) { addLog(r.err || '请刷新后继续保存的战斗', 'bad'); refreshCmd(); return; }
      addLog((r.err || '这场对战作废了') + (r.gone ? '' : '（这场对战作废，不扣层数）'), 'bad');
      app.S.over = 'void'; afterTurn(); return;
    }
    app.S = r.S;
    // 打完了：马上把结算结果记进本机存档（在播放动画之前），免得这期间自动上传的还是旧存档
    if (r.end) { app.S.srvEnd = r.end; if (srvEnd) { var f0 = srvEnd; srvEnd = null; try { f0(r.end); } catch (e) { console.error(e); } } }
    try {
      await play(r.evs || []);
      for (var cut = cutDue(); cut; cut = cutDue()) { renderSnap(snap(app.S)); await playCut(cut); }
    } catch (err) { try { console.error('[battle] 回合出错', err); } catch (e2) {} }
    busy = false; afterTurn();
  }
  // 星球挑战：对战界面顶部可以拉下来的「星级要求」面板（opt.stars = { title, list(S) → [{ t, st, s, had }] }）
  var starOpt = null, starOpen = false;
  function drawStars() {
    var el = $('star-pull');
    if (!el) { el = document.createElement('div'); el.id = 'star-pull'; el.className = 'star-pull'; $('battle').insertBefore(el, $('battle').firstChild);
      el.addEventListener('click', function (e) { if (e.target.closest('[data-starpull]')) { starOpen = !starOpen; drawStars(); } }); }
    if (!starOpt || !app.S) { el.hidden = true; return; }
    el.hidden = false;
    var L = starOpt.list(app.S), n = L.filter(function (x) { return x.st === 'done' || x.st === 'keep' || x.st === 'now'; }).length;
    el.innerHTML = '<button type="button" class="sp-tab" data-starpull="1" aria-expanded="' + starOpen + '">★ 星级要求 <small>' + n + ' / ' + L.length + '</small> ' + (starOpen ? '▴' : '▾') + '</button>' +
      (starOpen ? '<div class="sp-panel"><b>' + esc(starOpt.title) + '</b><ol>' + L.map(function (x) { return '<li class="sp-' + x.st + '"><span class="sp-star">' + (x.had ? '★' : '☆') + '</span><span class="sp-t">' + esc(x.t) + '</span><em>' + esc(x.s) + '</em></li>'; }).join('') + '</ol><p class="hint">★ 表示之前已经拿到过这颗星。「保持中」「目前满足」要坚持到战斗结束才算数。</p></div>' : '');
  }
  // 剧情对战：对方偷袭，开场先打出一招（玩家这一回合不行动），然后正常开始。界面上不额外说明
  async function prePlay(evs) {   // 服务器结算的对战：播放服务器算好的偷袭
    busy = true; refreshCmd();
    await new Promise(function (r) { setTimeout(r, 450); });
    await play(evs);
    busy = false; afterTurn();
  }
  async function preStrike() {
    var S = app.S; if (!S || S.over) return;
    busy = true; refreshCmd();
    await new Promise(function (r) { setTimeout(r, 450); });
    var evs = resolveTurn(S, [{ kind: 'pass' }, aiChoose(S)]);
    await play(evs);
    busy = false; afterTurn();
  }
  /* 剧情对战中途插播对话：opt.cuts = [{ hp: 700, lines: [{ n: '说话人', t: '台词' }, ...] }]
   * 对方在场精灵的体力降到 hp 以下（且没倒下）时，暂停对战，弹出对话框逐句播放，点击继续。每段只播一次 */
  function cutDue() {
    var S = app.S; if (!S || S.over || !storyCuts.length) return null;
    var foe = S.sides[1].team[S.sides[1].active];
    for (var i = 0; i < storyCuts.length; i++) if (!storyCuts[i].done && foe && !foe.fainted && foe.hp <= storyCuts[i].hp) return storyCuts[i];
    return null;
  }
  function playCut(c) {
    c.done = true;
    return new Promise(function (resolve) {
      var k = 0, box = document.createElement('div');
      box.className = 'bt-cut'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '剧情对话');
      document.body.appendChild(box);
      function draw() {
        var L = c.lines[k];
        box.innerHTML = '<div class="bt-cut-box">' + (L.n ? '<b class="bt-cut-n">' + esc(L.n) + '</b>' : '') + '<p class="' + (L.n ? '' : 'narr') + '">' + esc(L.t) + '</p><span class="bt-cut-next">' + (k < c.lines.length - 1 ? '点击继续 ▼' : '点击回到对战') + '</span></div>';
      }
      function step() { k++; if (k >= c.lines.length) { box.remove(); document.removeEventListener('keydown', key); resolve(); } else draw(); }
      function key(e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); step(); } }
      box.addEventListener('click', step); document.addEventListener('keydown', key);
      draw();
    });
  }
  /* 联网切磋（由 social.js 调用）
   * opt = { S, side, foe, mode, onAct(act), onRepl(k), onQuit(), onOver(result), onEnd() }
   * 结算都在发起方的浏览器里做，结果通过 pvpApply 播放 */
  function pvpClock() {
    if (!pvp || !pvp.deadline) return '';
    var left = Math.max(0, Math.ceil((pvp.deadline - Date.now()) / 1000));
    return left <= 30 ? '（剩余 ' + left + ' 秒，超时将自动出招）' : '';
  }
  function startPvp(opt) {
    quitArmed = 0;
    setFieldBg(null); bgm('pvp');
    PV = opt.side; pvp = opt; pvp.waiting = false; pvp.q = Promise.resolve(); pvp.deadline = Date.now() + opt.seconds * 1000;
    app.S = opt.S; storyEnd = null; itemUsed = null;
    app.screen = 'battle'; app.logHTML = ''; $('log').innerHTML = '';
    $('builder').hidden = true; $('battle').hidden = false; $('endcard').hidden = true;
    shownIds = [null, null]; ['plate0', 'plate1'].forEach(function (id) { $(id).dataset.ready = ''; });
    castBegin(); $('btn-emote').hidden = !CONTENT.playerChatEnabled; $('btn-invite').hidden = false; $('btn-invite').disabled = false; $('btn-invite').textContent = '邀请全服观战';
    var me = app.S.sides[PV], foe = app.S.sides[1 - PV], nn = function (x) { return x.nick || SPMAP[x.id].name; };
    addLog(opt.brawl ? '与 ' + opt.foe + ' 的精灵大乱斗开始！' : '与 ' + opt.foe + ' 的 ' + (opt.label || opt.mode + 'v' + opt.mode) + (/争霸赛/.test(opt.label || '') ? ' 开始！' : ' 切磋开始！'), 'turn');
    if (!(app.S.hiddenEntry && app.S.hiddenEntry[1 - PV])) {
      addLog(foe.name + '派出了【' + nn(foe.team[0]) + '】，你派出了【' + nn(me.team[0]) + '】！', '');
      addLog('对手阵容：' + foe.team.map(function (x) { return nn(x) + ' LV' + x.lv; }).join('、'), 'dmg');
    }
    (opt.notes || []).forEach(function (t) { addLog(t, 'dmg'); });
    renderSnap(snap(app.S), true);
    showTab('moves'); refreshCmd();
    pvp.clock = setInterval(function () { if (pvp && !busy && app.S && !app.S.over) { var h = $('cmd-hint'), t = pvpClock(); if (t || /剩余/.test(h.textContent)) refreshCmd(); } }, 1000);
    HSVIEW.to({ top: 0, behavior: 'smooth' });
  }
  // 播放一回合的结果；S 是结算后的战况（应战方收到的是副本）
  function pvpApply(evs, S, seconds) {
    if (!pvp) return Promise.resolve();
    var P = pvp;
    P.q = P.q.then(async function () {
      if (pvp !== P) return;
      busy = true; refreshCmd();
      await play(evs);
      if (pvp !== P) return;
      app.S = S; busy = false; P.waiting = false; P.deadline = Date.now() + (seconds || 90) * 1000;
      afterTurn();
    });
    return P.q;
  }
  // 对方掉线或离开：直接判定结果
  function pvpAbort(note, myResult) {
    if (!pvp || !app.S) return;
    var P = pvp;
    P.q = P.q.then(function () {
      if (pvp !== P || app.S.over) return;
      P.endNote = note; busy = false;
      app.S.over = myResult === 'draw' ? 'draw' : (myResult === 'win') === (PV === 0) ? 'win' : 'lose';
      addLog(note, 'bad'); showEnd();
    });
  }
  function arenaState() {
    var d = app.mode === 'rank' ? ensureDraft() : null;
    return { mode: app.mode, training: training(), own: ownSandbox(), selected: app.sel, bag: B().slice(),
      drafting: !!d && d.pick == null, draft: d && d.opts, train: { lv: app.train.lv, def: app.train.def } };
  }
  function arenaEdit(op, id, arg) {
    var s = SPMAP[id];
    if (!s || ownSandbox() || app.mode !== 'sandbox' && app.mode !== 'rank') return { ok: false, msg: '当前模式无法修改' };
    var bag = B(), idx = bag.indexOf(id);
    if (op === 'select') {
      if (app.mode !== 'sandbox') return { ok:false, msg:'排位阵容已锁定' };
      if (training()) app.sel = id;
      else {
        if (idx >= 0 && idx !== arg) return { ok:false, msg:'这只精灵已经在阵容中了' };
        if (arg >= 0 && arg < bag.length) bag[arg] = id;
        else if (bag.length < 5) bag.push(id);
        else return { ok:false, msg:'阵容已满，请先选择要更换的精灵' };
        app.sel = id;
      }
    } else if (op === 'move') {
      if (s.moves.concat(s.hidden).indexOf(arg) < 0) return { ok:false, msg:'无法配置这个技能' };
      var lo = app.loadout[id], mi = lo.indexOf(arg);
      if (mi >= 0) lo.splice(mi, 1);
      else if (lo.length < 4) lo.push(arg);
      else return { ok:false, msg:'最多装备4个技能，请先卸下一个' };
      saveLoadout();
    } else if (op === 'lead' && idx >= 0) { bag.splice(idx, 1); bag.unshift(id); if (app.mode === 'rank') saveDraft(); }
    else if (op === 'remove' && app.mode === 'sandbox' && !training() && idx >= 0) bag.splice(idx, 1);
    else return { ok:false, msg:'无法完成此操作' };
    renderBuilder(); return { ok:true };
  }
  window.HSBATTLE = { arenaState: arenaState, arenaEdit: arenaEdit, setSource: function (s) { app.source = s === 'backpack' ? s : 'wiki'; renderMode(); renderBuilder(); }, rankRules: function () { return '<p>S2 赛季 · ' + RANK_ROSTER.length + ' 只已上色精灵参加排位</p><p>胜利获得1星，满3星晋级，失败扣1星，0星失败降级，黑铁保底。铂金至宗师含五个小段，每局最多' + MAX_TURNS + '回合</p><p>' + esc(rankDesc(app.rank.r, app.rank.stars, app.rank.dv)) + '</p>' + rankExpHTML() + (window.HSACC ? HSACC.rankRwHTML() : ''); }, renderMode: function () { renderMode(); if (app.mode !== 'brawl') renderBuilder(); }, start: startStory, startPvp: startPvp, pvpApply: pvpApply, pvpAbort: pvpAbort, pvpActive: function () { return !!pvp; }, showRewards:showRewards,
    // 竞技对战里给每只精灵记住的配招（平衡模式切磋选技能时沿用，改了也会记回来）
    loadout: function (id) { return app.loadout[id] ? app.loadout[id].slice() : []; },
    // 观战转播：social.js 连上服务器后把发送函数交给这里
    setCaster: function (fn) { caster = fn; },
    castResync: function () { if (CAST.on && caster && app.S) { caster('start', { head: Object.assign({ resume: 1 }, CAST.head), snap: castSnap(flipSnap(battleSnapshotView(snap(app.S), PV))), log: CAST.all.slice(-60) }); } },
    castViewers: castViewers,
    castInvited: function (ok, msg) { var b = $('btn-invite'); if (ok) { b.disabled = true; b.textContent = '已邀请全服观战'; } else b.disabled = false; if (CAST.on) addLog(msg, 'dmg'); },
    castNote: function (msg) { if (CAST.on) addLog(msg, 'dmg'); },
    spectatorEmote: spectatorEmote,
    peerEmote: function (id) { if (!pvp) return; showEmote(1, id); castFx({ a: 'emote', i: 1, e: id }); },
    setLoadout: function (id, mv) { if (!SPMAP[id] || !Array.isArray(mv) || !mv.length) return; app.loadout[id] = mv.slice(0, 4); saveLoadout(); } };
  var shownIds = [null, null];
  window.HSBATTLE.prepare = prepareBattle;
  window.HSBATTLE.loading = function () { return battleRequest || !!battleLoad; };
  /* ---------- 联网切磋：PV 是「我」在对战里的位置（0 发起方 / 1 应战方），画面始终把自己放在下方 ---------- */
  var PV = 0, pvp = null;
  function V(i) { return i ^ PV; }
  /* ---------- 技能特效（2026-10-25）：用简单的 emoji 增强打击感，可以在顶栏「设置」里关掉（只存本设备） ---------- */
  var FX_KEY = 'hs-fx-v1';
  window.HSFX = { on: function () { try { return localStorage.getItem(FX_KEY) !== '0'; } catch (e) { return true; } }, set: function (v) { try { localStorage.setItem(FX_KEY, v ? '1' : '0'); } catch (e) {} },
    shake: function () { try { return localStorage.getItem('hs-shake-v1') !== '0'; } catch (e) { return true; } }, setShake: function (v) { try { localStorage.setItem('hs-shake-v1', v ? '1' : '0'); } catch (e) {} } };   // 普通命中的抖动开关
  var FX_EMO = { 火: '🔥', 水: '💧', 草: '🍃', 电: '⚡', 冰: '❄️', 普通: '👊', 机械: '⚙️', 超能: '🔮', 暗影: '🌑', 光: '✨', 龙: '🐉', 飞行: '🌪️', 远古: '🗿', 地面: '🪨' };
  function fxPos(i) { var f = $('field'), m = $('mon' + i); if (!f || !m) return null; var a = f.getBoundingClientRect(), b = (m.querySelector('.face') || m).getBoundingClientRect(); return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2 }; }
  function fxSpawn(cls, emo, x, y, vars, ms, field) {
    var f = field || $('field'); if (!f) return; var el = document.createElement('span'); el.className = 'bfx ' + cls; el.textContent = emo; el.setAttribute('aria-hidden', 'true');
    el.style.left = x + 'px'; el.style.top = y + 'px'; for (var k in vars || {}) el.style.setProperty(k, vars[k]);
    f.appendChild(el); setTimeout(function () { el.remove(); }, ms || 700);
  }
  // 引爆只在受击方身上播放；观战共用此特效，不让当前在场精灵代替炸弹出招。
  function fieldFxPos(field, mon) {
    if (!field || !mon) return null;
    var f = field.getBoundingClientRect(), face = mon.querySelector('.face') || mon.querySelector('img') || mon, p = face.getBoundingClientRect();
    if (!f.width || !f.height) return null;
    var sx = field.offsetWidth / f.width, sy = field.offsetHeight / f.height;
    return { x: (p.left + p.width / 2 - f.left) * sx - field.clientLeft,
      y: (p.top + p.height / 2 - f.top) * sy - field.clientTop, width: p.width * sx, height: p.height * sy };
  }
  var PLUTO_FAN = 'images/battle/pluto-fan.webp', PLUTO_CLEAVE = 'images/battle/pluto-cleave.webp';
  var PLUTO_ASSETS = [PLUTO_FAN, PLUTO_CLEAVE], TIDE_MOVE = '黑雾潮汐';
  var TIDE_ART = {
    front: 'images/battle/inkarm-tide-front.webp',
    crest: 'images/battle/inkarm-tide-crest.webp',
    whole: 'images/battle/inkarm-tide-whole.webp'
  };
  var TIDE_ASSETS = Object.values(TIDE_ART);
  var DRAGON_SWORD = 'images/battle/dragon-nether-sword.webp';
  // 光束和光轮共用 4698 × 3376 的有效画面，裁切后的各层保留原坐标。
  var MOON_WIDTH = 4698, MOON_HEIGHT = 3376;
  var MOON_ART = [
    ['ring-1', 154, 140, 839, 866], ['ring-2', 719, 776, 1076, 1048],
    ['ring-3', 1346, 1389, 1247, 1348], ['beam', 0, 0, 4698, 3376], ['rims', 154, 140, 2439, 2597]
  ];
  var MOON_ASSETS = MOON_ART.map(function (part) { return 'images/battle/moon-flash-' + part[0] + '.webp'; });
  var moonCasts = new WeakMap();
  HSFX.swordMove = function (move) { return move === '斩冥魔龙剑'; };
  HSFX.plutoMove = function (move) { return move === '黑暗收割' || move === '饮血刀光'; };
  HSFX.tideMove = function (move) { return move === TIDE_MOVE; };
  HSFX.moonMove = function (move) { return move === '翔月极闪'; };
  HSFX.moveAssets = function (move) { return HSFX.plutoMove(move) ? PLUTO_ASSETS : HSFX.tideMove(move) ? TIDE_ASSETS : HSFX.swordMove(move) ? [DRAGON_SWORD] : HSFX.moonMove(move) ? MOON_ASSETS : null; };
  HSFX.skillAssets = PLUTO_ASSETS.concat(TIDE_ASSETS, DRAGON_SWORD, MOON_ASSETS);
  function fxImage(source) {
    return 'url("' + new URL(window.HSASSETS ? HSASSETS.url(source) : source, document.baseURI).href + '")';
  }
  function animatedFx() { return HSFX.on() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function moonArt(parent, index) {
    var p = MOON_ART[index], el = document.createElement('span');
    el.className = 'moon-' + (index < 3 ? 'ring' : p[0]);
    el.style.left = (p[1] * 100 / MOON_WIDTH) + '%'; el.style.top = (p[2] * 100 / MOON_HEIGHT) + '%';
    el.style.width = (p[3] * 100 / MOON_WIDTH) + '%'; el.style.height = (p[4] * 100 / MOON_HEIGHT) + '%';
    el.style.backgroundImage = fxImage(MOON_ASSETS[index]); parent.appendChild(el);
    return el;
  }
  HSFX.moonCancel = function (field) {
    var cast = moonCasts.get(field);
    if (cast && !cast.striking) cast.clear();
  };
  HSFX.moonCharge = function (field, attacker, target, quick) {
    if (!animatedFx() || !attacker || attacker.classList.contains('battle-entry-empty')) return false;
    var face = attacker.querySelector('.face'), from = fieldFxPos(field, attacker), to = fieldFxPos(field, target);
    if (!face || !face.animate || !from || !to || !from.height || !to.height) return false;
    var previous = moonCasts.get(field); if (previous) previous.clear();
    var w = field.clientWidth, h = field.clientHeight, dir = target.classList.contains('p0') ? -1 : 1;
    var hitX = Math.max(w * .1, Math.min(w * .9, to.x));
    var hitY = Math.min(h * .93, to.y + to.height * .42);
    var artWidth = w * .92, toward = dir > 0 ? hitX : w - hitX;
    var offset = Math.max(0, Math.min(w - artWidth, toward - artWidth * .77));
    var start = offset + artWidth * .075, skyX = dir > 0 ? start : w - start, skyY = h * .16;
    var stage = document.createElement('span'); stage.className = 'moon-flash'; stage.setAttribute('aria-hidden', 'true');
    var art = document.createElement('span'); art.className = 'moon-art'; stage.appendChild(art);
    art.style.width = artWidth + 'px'; art.style.height = '100%';
    art.style.left = (dir > 0 ? offset : w - offset - artWidth) + 'px';
    art.style.top = '0'; art.style.scale = dir + ' 1';
    var chargeMs = quick ? 480 : 940, ringMs = quick ? 110 : 220;
    for (var i = 0; i < 3; i++) {
      var ring = moonArt(art, i);
      ring.style.setProperty('--moon-ring-ms', ringMs + 'ms');
      ring.style.animationDelay = (chargeMs - ringMs - (2 - i) * (quick ? 80 : 155)) + 'ms';
    }
    field.appendChild(stage); attacker.classList.add('moon-caster');
    var rise = face.animate([
      { translate: '0px 0px', scale: '1' },
      { translate: (skyX - from.x) + 'px ' + (skyY - from.y) + 'px', scale: '.38' }
    ], { duration: quick ? 310 : 580, easing: 'cubic-bezier(.22,.65,.32,1)', fill: 'forwards' });
    var cast = { attacker: attacker, face: face, art: art, rise: rise, from: from, hitX: hitX, hitY: hitY,
      arrival: (hitX + dir * Math.min(to.width * .20, w * .075) - from.x) + 'px ' + (hitY - h * .37 - from.y) + 'px',
      ready: performance.now() + chargeMs };
    cast.clear = function () {
      clearTimeout(cast.timer); rise.cancel(); if (cast.returning) cast.returning.cancel();
      attacker.classList.remove('moon-caster'); stage.remove(); moonCasts.delete(field);
    };
    cast.timer = setTimeout(cast.clear, chargeMs + (quick ? 2000 : 3700));
    moonCasts.set(field, cast);
    return true;
  };
  HSFX.moonStrike = async function (field, attacker, quick, crit) {
    var cast = moonCasts.get(field);
    if (!cast || cast.attacker !== attacker || cast.striking) return;
    cast.striking = true; clearTimeout(cast.timer);
    await new Promise(function (done) { setTimeout(done, Math.max(0, cast.ready - performance.now())); });
    if (!cast.art.isConnected) { cast.clear(); return; }
    var beam = document.createElement('span'); beam.className = 'moon-reveal';
    moonArt(beam, 3); moonArt(beam, 4); cast.art.appendChild(beam);
    // 前缘在光束层上方，完整光轮留在下方，因此光束只盖住后半圈。
    var travel = quick ? 90 : 165;
    var flight = beam.animate([
      { clipPath: 'polygon(0 0, 11% 0, 0 17%, 0 0, 0 0)' },
      { clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 100%)' }
    ], { duration: travel, easing: 'cubic-bezier(.48,.05,.57,1)', fill: 'backwards' });
    var vanish = cast.face.animate([{ opacity: 0 }, { opacity: 0 }], { duration: travel, fill: 'forwards' });
    await flight.finished.catch(function () {});
    if (moonCasts.get(field) !== cast) { vanish.cancel(); return; }
    var tail = quick ? 270 : 520;
    fxSpawn('moon-crash', '', cast.hitX, cast.hitY, { '--moon-tail': tail + 'ms' }, tail, field);
    if (HSFX.shake() || crit) field.animate([
      { transform: 'translate(0,0)' }, { transform: 'translate(-9px,6px)', offset: .10 },
      { transform: 'translate(6px,-4px)', offset: .23 }, { transform: 'translate(-4px,2px)', offset: .38 },
      { transform: 'translate(2px,-1px)', offset: .55 }, { transform: 'translate(0,0)' }
    ], { duration: quick ? 180 : 340 });
    cast.returning = cast.face.animate([
      { translate: cast.arrival, scale: '.64', opacity: 0 },
      { translate: cast.arrival, scale: '.72', opacity: 1, offset: .22 },
      { translate: cast.arrival, scale: '.72', opacity: 1, offset: .55 },
      { translate: cast.arrival, scale: '.64', opacity: 0, offset: .68, easing: 'steps(1,end)' },
      { translate: '0px 0px', scale: '1', opacity: 0, offset: .69 },
      { translate: '0px 0px', scale: '1', opacity: 1 }
    ], { duration: tail });
    cast.rise.cancel(); vanish.cancel();
    fxSpawn('moon-return', '', cast.from.x, cast.from.y, { '--moon-tail': tail + 'ms' }, tail, field);
    cast.art.animate([{ opacity: 1 }, { opacity: 1, offset: .35 }, { opacity: 0 }], { duration: tail, fill: 'forwards' });
    cast.timer = setTimeout(cast.clear, tail);
    return true;
  };
  HSFX.dragonSword = function (field, attacker, mon, quick) {
    if (!animatedFx()) return;
    var p = fieldFxPos(field, mon); if (!p || !p.width || !p.height) return;
    var h = field.clientHeight, w = field.clientWidth, ms = quick ? 390 : 780;
    var width = Math.min(h * 269 / 940, w * .42);
    var x = Math.max(width / 2, Math.min(w - width / 2, p.x));
    fxSpawn('dragon-sword', '', x, 0, {
      '--sword-art': fxImage(DRAGON_SWORD), '--sword-width': width + 'px',
      '--sword-time': ms + 'ms'
    }, ms + 40, field);
    var from = fieldFxPos(field, attacker);
    if (!from || !from.width || !attacker.animate || attacker.classList.contains('battle-entry-empty')) return;
    var dx = p.x - from.x, right = dx >= 0;
    var padding = Math.max(from.width, attacker.offsetWidth) / 2 + 24;
    var pastRight = w - from.x + padding, pastLeft = -from.x - padding;
    var contact = dx + 'px 0px';
    // 剑在 18% 时触地。立绘到达同一位置后，从裁切区外换边。
    var rush = attacker.animate([{ translate: '0px 0px' }, { translate: contact }], {
      duration: ms * .18, easing: 'cubic-bezier(.56,.04,.91,.5)', fill: 'forwards'
    });
    return rush.finished.then(function () {
      attacker.animate([
        { translate: contact },
        { translate: (right ? pastRight : pastLeft) + 'px 0px', offset: .34, easing: 'steps(1,end)' },
        { translate: (right ? pastLeft : pastRight) + 'px 0px', offset: .38, easing: 'cubic-bezier(.18,.24,.66,1)' },
        { translate: '0px 0px' }
      ], { duration: quick ? 165 : 330, fill: 'backwards' });
      rush.cancel();
    }, function () {});
  };
  HSFX.plutoSlash = function (field, mon, cleave, quick) {
    if (!animatedFx()) return false;
    var p = fieldFxPos(field, mon); if (!p || !p.width || !p.height) return false;
    var size = Math.max(52, Math.min(p.width * 1.28, p.height * 1.55, field.clientHeight * .82, 340));
    var ms = cleave ? (quick ? 260 : 590) : (quick ? 210 : 420);
    fxSpawn('pluto-slash ' + (cleave ? 'pluto-cleave' : 'pluto-fan'), '', p.x, p.y, {
      '--blade-image': fxImage(cleave ? PLUTO_CLEAVE : PLUTO_FAN), '--blade-size': size + 'px', '--blade-ms': ms + 'ms',
      '--blade-facing': mon.classList.contains('p0') ? '-1' : '1'
    }, ms + 40, field);
    if (cleave && HSFX.shake()) {
      field.classList.remove('bshake', 'bshake-s');
      field.style.setProperty('--harvest-shake-ms', ms + 'ms');
      restartAnim(field, 'harvest-shake');
    }
    return true;
  };
  // 推进和收尾共用场地坐标，卷起的浪头单独对准受击精灵。
  HSFX.tide = function (field, mon, landed, quick) {
    if (!animatedFx()) return false;
    var p = fieldFxPos(field, mon); if (!p || !p.width || !p.height) return false;
    var left = mon.classList.contains('p0'), w = field.clientWidth, h = field.clientHeight;
    var linger = quick ? 660 : 1750;
    var wave = field.querySelector('.inkarm-tide[data-side="' + (left ? 0 : 1) + '"]:not(.tide-landed)');
    if (!landed && wave) { clearTimeout(wave.tideTimer); wave.remove(); wave = null; }
    if (!wave) {
      // 新图的浪头中心在约 82% 处，末端留在画面内。
      var width = Math.min(w, (left ? w - p.x : p.x) / .82);
      var height = Math.min(h * .91, Math.max(h * .48, p.height * .96));
      var travel = landed ? 0 : quick ? 230 : 690;
      wave = document.createElement('span');
      wave.className = 'bfx inkarm-tide';
      wave.dataset.side = left ? '0' : '1';
      wave.setAttribute('aria-hidden', 'true');
      wave.style.left = (left ? w - width : 0) + 'px';
      wave.style.top = (Math.min(h, p.y + p.height * .54 + height * .10) - height) + 'px';
      wave.style.width = width + 'px';
      wave.style.height = height + 'px';
      wave.style.setProperty('--tide-facing', left ? '-1' : '1');
      wave.style.setProperty('--tide-entry', travel + 'ms');
      wave.style.setProperty('--tide-linger', linger + 'ms');
      ['front', 'whole'].forEach(function (part) {
        var layer = document.createElement('span'); layer.className = 'tide-' + part;
        layer.style.backgroundImage = fxImage(TIDE_ART[part]); wave.appendChild(layer);
      });
      wave.tideReady = performance.now() + travel;
      field.appendChild(wave);
    }
    clearTimeout(wave.tideTimer);
    if (landed) {
      var remaining = Math.max(0, wave.tideReady - performance.now()), hold = quick ? 440 : 850;
      var crestWidth = Math.min(w * .46, Math.max(88, p.width * 1.2), 300);
      var crestHeight = Math.min(h * .94, Math.max(h * .67, p.height * 1.31));
      var x = Math.max(crestWidth / 2, Math.min(p.x, w - crestWidth / 2));
      var y = Math.max(0, Math.min(p.y + p.height * .56, h) - crestHeight);
      wave.style.setProperty('--tide-delay', remaining + 'ms');
      wave.style.setProperty('--tide-crash', hold + 'ms');
      wave.classList.add('tide-landed');
      fxSpawn('tide-impact', '', x, y, {
        '--tide-crest-image': fxImage(TIDE_ART.crest), '--tide-width': crestWidth + 'px', '--tide-height': crestHeight + 'px',
        '--tide-facing': left ? '-1' : '1', '--tide-delay': remaining + 'ms', '--tide-crash': hold + 'ms'
      }, remaining + hold + 40, field);
      wave.tideTimer = setTimeout(function () { wave.remove(); }, remaining + hold + 40);
    } else {
      wave.tideTimer = setTimeout(function () { wave.remove(); }, linger + 270);
    }
    return true;
  };
  function bombBurst(field, mon, onBurst, quick) {
    if (!field || !mon) return;
    var p = HSFX.on() && fieldFxPos(field, mon);
    if (p) fxSpawn('bomb-core', '💣', p.x, p.y, null, 440, field);
    setTimeout(function () {
      if (!field.isConnected || !mon.isConnected) return;
      if (p) {
        var radius = Math.max(48, Math.min(110, p.width * .7));
        for (var k = 0; k < 20; k++) {
          var angle = k * Math.PI * 2 / 10 + (k >= 10 ? .23 : 0), distance = radius * (k >= 10 ? .62 : 1);
          fxSpawn('bomb-flame', '🔥', p.x, p.y, { '--dx': (Math.cos(angle) * distance) + 'px', '--dy': (Math.sin(angle) * distance * .8 - 18) + 'px', '--rot': ((k % 2 ? 1 : -1) * 35) + 'deg', '--d': ((k % 3) * 25) + 'ms' }, 900, field);
        }
      }
      if (onBurst) onBurst();
    }, quick ? 100 : 280);
  }
  HSFX.bomb = bombBurst;
  HSFX.statusLand = function (field, mon, type, shield) {
    var p = HSFX.on() && fieldFxPos(field, mon);
    if (p) fxSpawn('boom status-land', shield ? '🛡️' : FX_EMO[type] || '✦', p.x, p.y, null, 600, field);
  };
  // 出招：攻击技能从自己飞向对方；变化技能里作用在对方身上的飞过去，作用在自己身上的在自己身边冒出来
  function fxUse(e) {
    if (!HSFX.on()) return;
    if (HSFX.moonMove(e.move)) return HSFX.moonCharge($('field'), $('mon' + V(e.side)), $('mon' + (1 - V(e.side))), app.fast);
    if (HSFX.tideMove(e.move)) return HSFX.tide($('field'), $('mon' + (1 - V(e.side))), false, app.fast);
    if (HSFX.plutoMove(e.move) || HSFX.swordMove(e.move)) return true;
    var mv = M[e.move] || (e.move === '挣扎' ? STRUGGLE : e.move === '月之亮面' ? LIGHTSIDE : {}), emo = FX_EMO[e.type || mv.type] || '✦', me = V(e.side), foe = 1 - me;
    var a = fxPos(me), b = fxPos(foe); if (!a || !b) return;
    // 2026-10-25：物理攻击用身体撞过去；特殊攻击是远程特效（从自己飞向对方）
    if (mv.cat === '物攻') {
      var mon = $('mon' + me), img = mon && mon.querySelector('.face img');
      if (img) { img.style.setProperty('--rx', ((b.x - a.x) * 0.62 * (me === 1 ? -1 : 1)) + 'px');   /* 右边的立绘是镜像的，横向要反过来 */ img.style.setProperty('--ry', ((b.y - a.y) * 0.62) + 'px'); mon.classList.remove('lunge0', 'lunge1'); restartAnim(mon, 'ram' + me); }
      return true;
    }
    var toFoe = mv.cat !== '变化' || targetsFoe(mv);
    if (toFoe) { for (var n = 0; n < 3; n++) (function (n) { setTimeout(function () { fxSpawn('fly', emo, a.x, a.y, { '--dx': ((b.x - a.x) * .83) + 'px', '--dy': ((b.y - a.y) * .83 + (n - 1) * 18) + 'px' }, 520); }, n * 70); })(n); }
    else { for (var k = 0; k < 4; k++) fxSpawn('aura', mv.heal || mv.healLost ? '💚' : mv.selfStage ? '💪' : emo, a.x + (k - 1.5) * 26, a.y + 20, { '--d': (k * 80) + 'ms' }, 900); }
  }
  // 命中：在对方身上炸开；暴击更大
  function fxHit(e) {
    if (!HSFX.on()) return;
    if (e.impact && HSFX.tideMove(e.impact.move) && (e.amount > 0 || e.guarded)) {
      HSFX.tide($('field'), $('mon' + V(e.side)), true, app.fast); return;
    }
    if (e.impact && (HSFX.swordMove(e.impact.move) || HSFX.moonMove(e.impact.move))) return;
    if (!(e.amount > 0)) return;
    if (e.impact && HSFX.plutoMove(e.impact.move)) {
      HSFX.plutoSlash($('field'), $('mon' + V(e.side)), false, app.fast); return;
    }
    var p = fxPos(V(e.side)); if (!p) return;
    var emo = e.kind && e.kind !== 'fixed' ? ({ 寄生: '🌱', 溺水: '🫧', 流血: '🩸', 中毒: '☠️', 烧伤: '🔥', 冻伤: '🧊', 凋零之蚀: '🥀' })[e.kind] || '💥' : e.kind === 'fixed' ? '💢' : '💥';
    fxSpawn('boom' + (e.crit ? ' crit' : ''), emo, p.x, p.y, null, 600);
    var type = e.impact && e.impact.type;
    if (FX_EMO[type]) for (var k = 0; k < (e.crit ? 5 : 3); k++) fxSpawn('spark', FX_EMO[type], p.x, p.y, { '--dx': (Math.cos(k * 2.1) * 60) + 'px', '--dy': (Math.sin(k * 2.1) * 50) + 'px' }, 650);
  }
  function fxHeal(e) { if (!HSFX.on()) return; var p = fxPos(V(e.side)); if (!p) return; for (var k = 0; k < 3; k++) fxSpawn('aura', '💚', p.x + (k - 1) * 28, p.y + 20, { '--d': (k * 90) + 'ms' }, 900); }
  function fxMiss(e) { if (!HSFX.on()) return; var p = fxPos(V(e.side)); if (p) fxSpawn('aura', '💨', p.x + 30, p.y, null, 700); }
  function flipSnap(sn) { return PV && sn ? { turn: sn.turn, sides: [sn.sides[1], sn.sides[0]] } : sn; }
  function hpClass(h, m) { var r = h / m; return r > 0.5 ? '' : r > 0.2 ? 'mid' : 'low'; }
  // 状态只在战场顶部展示；保留按钮节点，让点开的说明随回合更新。
  var STATUS_EMOJI = {
    物攻: '💪', 特攻: '✨', 物防: '🛡️', 特防: '🔰', 速度: '💨', 命中: '🎯', 闪避: '👣',
    烧伤: '🔥', 冻伤: '🧊', 冰冻: '❄️', 中毒: '☠️', 麻痹: '⚡', 睡眠: '💤', 混乱: '💫',
    害怕: '😨', 失明: '🙈', 石化: '🗿', 疲惫: '😮‍💨', 流血: '🩸', 寄生: '🌱', 溺水: '🫧',
    恶魔触手: '🐙', 寒流: '🌬️', 伪装雪人: '⛄', 化雪: '💧', 幸运: '🍀', 厄运: '🕸️', 命运: '🎲', 无常命运: '🎲', 破石印记: '🪨', 碎震: '💢',
    孤王之傲: '🛡️', 高地之王: '🏔️', 护盾: '🛡️', 免疫下次攻击: '🪽', 不灭之躯: '❤️‍🔥', 沌雾光影: '🌫️', 亘古镇压: '⛓️',
    解析: '🔎', 侵扰: '📡', 蚀迹: '🔆', 烙印: '⚡', 引雷: '🌩️', 下次必中: '🎯',
    熔化: '🫠', 异色: '🌈', 星星魔法: '⭐', 残月之痕: '🌘', 闪光: '🔆', 被听穿: '👂',
    瘴气: '☁️', 瘴毒傀儡: '🎭', 凋零之蚀: '🥀', 爆燃蓄力: '🔥', 协奏: '🎶',
    潜水蓄力: '🤿', 斑斓之姿: '🌈', 本源之姿: '🌐', 月升: '🌙', 月蚀: '🌑', 光影之月: '🌗',
    必中必暴: '💥', 下次暴击: '💥', 招架: '⚔️', 免疫异常: '💊', 风王结界: '🌪️',
    灼穿之音: '🎶', 耀音律: '🔆', 灼音律: '🔥', 惑音律: '🎵', 全弹搭载: '🚀', 强效外壳: '🛡️',
    烙印冷却: '⏳', 蚀迹冷却: '⏳', '雷明·电': '⚡', '雷明·光': '🔆', 闪电云: '🌩️',
    逆鳞: '🐉', 恒压: '🌀', 绿色幻境: '🌿', 光滑皮肤: '💧', 无法切换: '🔒', 先制: '⏩',
    祈雨: '🌧️', 三相归元: '🔺', 收魂: '👻', 虚空化: '🫥', 电磁感应: '🧲', 闪电漩涡: '🌩️',
    风雷滚滚: '🌪️', 反击风暴: '⚔️', 被招架: '⚔️', 禁用变化: '🚫', 引爆: '💣', 月之暗面: '🌑',
    冰雹: '🌨️', 禁止强化: '🚫', 万灵封印: '🔐', 流火: '☄️', 静谧水域: '💧',
    物伤减半: '🛡️', 特伤减半: '🔰', 纯净护盾: '🛡️', 纯净领域: '🕊️', 黑雾潮汐: '🌫️',
    易伤: '💔', 伤害: '📉', 孢子沼泽: '🍄', 白雾: '🌫️', 丛林法则: '🌳', 海妖之歌: '🎵',
    减伤: '🛡️', 必定暴击: '💥', 寂灭幽映: '👤', 坚不可摧: '🏰', 磁暴反冲: '🧲',
    元素亲和: '🔮', 双管体力: '❤️', 第二乐章: '🎵',
    探索:'🔍', 木棉:'🌱', 水涌:'🌊', 火灼:'🔥', 钢铁之轮:'⚙️', 升温灼烧:'♨️',
    谛听: '👂', 灵耳谛听: '👂', 稳健: '🛡️', 黄耳之力: '💪', 禁疗: '🚫', '？？？': '❔'
  };
  function fieldStatuses(box, chips) {
    var old = Array.from(box.children);
    chips.forEach(function (c, n) {
      var label = c.t.match(/【([^】]+)】/), name = (label ? label[1] : c.t).replace(/(?:\s*[+−-]?\d|\s*×|\s+·).*$/, ''), key = c.k + '|' + name + '|' + n;
      var node = old[n];
      if (!node || node.dataset.statusKey !== key) {
        node = document.createElement('button'); node.type = 'button'; node.dataset.statusKey = key;
        node.innerHTML = '<span class="status-emoji" aria-hidden="true"></span><sub class="status-count" aria-hidden="true"></sub><span class="tip" role="tooltip"></span>';
        if (old[n]) old[n].replaceWith(node); else box.appendChild(node);
      }
      node.className = 'status-icon ' + c.k;
      node.setAttribute('aria-label', c.t + '，点击查看效果');
      if (!node.hasAttribute('aria-expanded')) node.setAttribute('aria-expanded', 'false');
      var emoji = STATUS_EMOJI[name] || (/^ab\b/.test(c.k) ? '🧬' : /^刻印/.test(c.t) ? '💎' : /^纹章/.test(c.t) ? '🏅' : /^装备/.test(c.t) ? '🎒' : /^增伤/.test(c.t) ? '💥' : '🌟');
      if (node.firstChild.textContent !== emoji) node.firstChild.textContent = emoji;
      var match = c.t.match(/([+−-]?\d+(?:\.\d+)?(?:\/\d+)?%?)$/), badge = match ? match[1] : '';
      var poison = c.t.match(/×(\d+)\s*·\s*(\d+)$/); if (poison) badge = poison[1] + '·' + poison[2];
      node.style.setProperty('--status-width', badge.length > 4 ? (badge.length * 6 + 8) + 'px' : '');
      var sub = node.querySelector('sub'); sub.hidden = !badge; if (sub.textContent !== badge) sub.textContent = badge;
      var tip = '<b>' + esc(c.h || c.t) + '</b>' + esc(c.d || c.t), tipNode = node.querySelector('.tip');
      if (tipNode.innerHTML !== tip) tipNode.innerHTML = tip;
    });
    old.slice(chips.length).forEach(function (node) { node.remove(); });
  }
  function renderSnap(sn, instant) {
    if (instant) initRankRoster();
    sn = flipSnap(battleSnapshotView(sn, PV));
    if (CAST.on) { CAST.snap = castSnap(sn); castQueue(); }
    var trn = app.S && app.S.training, world = app.S && app.S.worldBoss, limit = world ? world.limit : MAX_TURNS, nol = !world && (trn || (app.S && app.S.noLimit));
    $('turnNo').textContent = nol ? sn.turn : Math.min(sn.turn, limit);
    var left = nol ? 999 : limit - sn.turn; $('turnMax').textContent = trn ? '训练 · 不限回合' : nol ? '不限回合' : left <= 0 ? '最后一回合' : '上限 ' + limit; $('turnMax').className = 'tmax' + (!trn && left <= 10 ? ' warn' : '');
    // 多管体力（第十九段的玫瑰星云）：每管颜色不同，血条底色是下一管的颜色
    function mbCls(sd) { var b = sd.bars; return 'hpbar' + (b ? ' mb mb' + b[0] + (b[0] < b[1] - 1 ? ' mbn' : '') : ''); }
    function mbFill(sd) { return sd.bars ? ' nb' + sd.bars[0] : ''; }
    function hpTxt(sd) { if (sd.concealed) return ''; return sd.dummy ? '体力 ∞' : sd.hp + ' / ' + sd.maxhp + (sd.bars ? ' · 第 ' + (sd.bars[0] + 1) + '/' + sd.bars[1] + ' 管' : ''); }
    function plateHTML(sd, opp, i) {
      return '<span class="tape ' + (i ? 'r' : 'l') + '"></span>' +
        '<div class="row1"><span class="pn">' + esc(sd.name) + '</span>' + typeTips(sd, opp) + statTip(sd, i === 1 && (rankOn() || sd.concealed)) +
          (sd.id === 'rosette' && sd.ability.n === '星云' ? '<span class="abil" tabindex="0" aria-label="特性 未知">特性 · ？？？<span class="tip" role="tooltip"><b>特性 · ？？？</b>？？？</span></span>' : '<span class="abil" tabindex="0" aria-label="特性 ' + esc(sd.ability.n) + '：' + esc(sd.ability.d) + '">特性 · ' + esc(sd.ability.n) +
          '<span class="tip" role="tooltip"><b>特性 · ' + esc(sd.ability.n) + '</b>' + esc(sd.ability.d) + (sd.ability.extra ? '<span class="tipx">' + esc(sd.ability.extra) + '</span>' : '') + '<span class="tipx">点击战场顶部的特性图标，查看当前是否生效</span></span></span>') + '<span class="who">' + esc(sd.dummy ? '训练木桩' : i ? (pvp ? pvp.foe : app.S && app.S.story ? app.S.story.foe + (app.S.story.diff ? ' · ' + app.S.story.diff : '') : '对手') : '你') + '</span></div>' +
        '<div class="' + mbCls(sd) + '"><i class="' + hpClass(sd.hp, sd.maxhp) + mbFill(sd) + '" style="width:' + (sd.hp / sd.maxhp * 100) + '%"></i></div>' +
        '<div class="hprow"><span>' + hpTxt(sd) + '</span><span class="pips">' +
        sd.team.map(function (t) { if (sd.entryPending) return '<span class="' + (t.fainted ? 'dead' : '') + '" title="' + (t.fainted ? '已倒下' : '尚可出战') + '"></span>'; var hide = i === 1 && sd.concealed; return '<span class="' + (hide ? 'unk' : t.fainted ? 'dead' : '') + (t.active ? ' cur' : '') + '" title="' + esc(hide ? '还没派出' : t.nick || SPMAP[t.id].name) + '">' + (hide ? '?' : '') + '</span>'; }).join('') + '</span></div>';
    }
    sn.sides.forEach(function (sd, i) {
      var pl = $('plate' + i), figure = $('mon' + i);
      pl.classList.remove('battle-entry-empty'); pl.inert = false; pl.removeAttribute('aria-hidden');
      figure.classList.toggle('battle-entry-empty', !!sd.concealed); figure.inert = !!sd.concealed; figure.setAttribute('aria-hidden', String(!!sd.concealed));
      if (sd.concealed) {
        var previous = sd.previous && Object.assign({}, sd.previous, { team: sd.team, entryPending: true, concealed: false });
        pl.innerHTML = previous ? plateHTML(previous, sn.sides[1 - i], i) : entryCountHTML(sd.team, false); pl.dataset.ready = ''; shownIds[i] = null;
        fieldStatuses($('field-status' + i), []);
        figure.classList.remove('withdrawing');
        var image = figure.querySelector('img'); image.removeAttribute('src'); image.alt = '';
        return;
      }
      var html = plateHTML(sd, sn.sides[1 - i], i);
      // 只更新内容，保留血条动画：首次整块写入，之后逐项更新
      var pkey = sd.id + '|' + sd.types.join(',') + '|' + sn.sides[1 - i].id + '|' + sn.sides[1 - i].types.join(',');
      if (!pl.dataset.ready || pl.dataset.id !== pkey) { pl.innerHTML = html; pl.dataset.ready = '1'; pl.dataset.id = pkey; }
      else {
        var bar = pl.querySelector('.hpbar i'); bar.style.width = (sd.hp / sd.maxhp * 100) + '%'; bar.className = hpClass(sd.hp, sd.maxhp) + mbFill(sd); pl.querySelector('.hpbar').className = mbCls(sd);
        pl.querySelector('.hprow > span').textContent = hpTxt(sd);
        var pn = pl.querySelector('.pn'); if (pn && pn.textContent !== sd.name) pn.textContent = sd.name;   // 改名（比如泰戈尔复活后变成「热血·泰戈尔」）
        var tmp = document.createElement('div'); tmp.innerHTML = html;
        pl.querySelector('.pips').innerHTML = tmp.querySelector('.pips').innerHTML;
        var lv = pl.querySelector('.lvc'), nlv = tmp.querySelector('.lvc');
        if (lv && nlv) { var open = lv.matches(':hover') || lv === document.activeElement; lv.querySelector('.tip').innerHTML = nlv.querySelector('.tip').innerHTML; if (open) fitTip({ target: lv }); }
      }
      fieldStatuses($('field-status' + i), sd.chips);
      var mon = $('mon' + i), img = mon.querySelector('img');
      var formScale = HSUI.battleFormScale(sd);
      mon.style.setProperty('--battle-form-scale', formScale);
      mon.classList.toggle('colossus', sd.id === 'odo' && formScale === 1);
      if (shownIds[i] !== sd.id + '|' + (sd.img || '')) {   // 换了图（比如BOSS中途换形态）也要重画
        shownIds[i] = sd.id + '|' + (sd.img || ''); mon.classList.remove('withdrawing'); img.src = sd.img || SPRITES[sd.id]; img.alt = sd.name;
        mon.classList.remove('fainted'); if (!instant) restartAnim(mon, 'enter');
      }
      if (sd.fainted) mon.classList.add('fainted'); else mon.classList.remove('fainted');
      mon.classList.toggle('miasma', sd.chips.some(function (c) { return c.t.indexOf('瘴气') === 0; }));
      mon.classList.toggle('giant', i === 1 && sd.id === 'rosette');   // 剧情里的玫瑰星云占满右半边（2026-10-31）
    });
  }
  function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(function () { el.classList.remove(cls); }, 900); }
  // 异常状态伤害数字的颜色（2026-10-24）
  var CANT_COLOR = { 麻痹: '#ffd21f', 害怕: '#9b4fd6', 冰冻: '#6fd3f5', 睡眠: '#7d8ec9', 石化: '#a08c72', 疲惫: '#9aa0a8' };   // 无法行动提示：每种状态各自的颜色
  var DOT_COLOR = { 寄生: '#2f8f3a', 溺水: '#1d3a8f', 流血: '#a3161c', 中毒: '#7b34b8', 烧伤: '#e35a12', 冻伤: '#2a9fd0', 凋零之蚀: '#5a4636' };
  function floatNum(i, text, cls, color) {
    fieldFloat($('field'), $('mon' + i), text, cls, color);
  }
  function fieldFloat(field, mon, text, cls, color) {
    var face = mon.querySelector('.face');
    var f = document.createElement('div'); f.className = 'float ' + (cls || ''); f.textContent = text; if (color) f.style.color = color;
    f.style.left = (mon.offsetLeft + face.offsetLeft + face.offsetWidth / 2) + 'px';
    // 巨型立绘会伸出战场；数字仍落在画面内，并留出向上飘动的空间。
    f.style.top = Math.max(Math.min(52, field.clientHeight / 2), Math.min(field.clientHeight - 32, mon.offsetTop + face.offsetTop + face.offsetHeight * .18)) + 'px';
    field.appendChild(f); setTimeout(function () { f.remove(); }, 950);
  }
  // 伤害数字前缀（2026-10-20）：克制 / 抵抗 / 暴击、暴击且克制、暴击但抵抗
  function hitLabel(e) { var s = e.eff > 1 ? '克制' : e.eff > 0 && e.eff < 1 ? '抵抗' : ''; return e.crit ? '暴击' + (s === '克制' ? '且克制' : s === '抵抗' ? '但抵抗' : '') : s; }
  // 2026-10-25：攻击技能命中画面就抖一下，暴击更剧烈（不使用手机震动）
  function shakeField(light) {
    if (light && !HSFX.shake()) return;   // 设置里关掉了普通命中的抖动（暴击照样抖）
    var f = $('field'); if (f) { f.classList.remove('bshake', 'bshake-s', 'harvest-shake'); restartAnim(f, light ? 'bshake-s' : 'bshake'); }
  }
  function banner(text, type) {
    var b = $('banner'); b.textContent = text; b.style.color = TYPE_COLOR[type] || 'var(--ink)';
    restartAnim(b, 'show');
  }
  // 提示框超出屏幕时往里挪
  function fitTip(e) {
    var el = e.target.closest && e.target.closest('.tt, .abil, .sc'); if (!el) return;
    var tip = el.querySelector('.tip'); if (!tip) return;
    tip.style.translate = '0px 0px'; tip.classList.remove('shifted');
    var r = tip.getBoundingClientRect(), vw = document.documentElement.clientWidth, dx = 0;
    if (r.left < 8) dx = 8 - r.left; else if (r.right > vw - 8) dx = vw - 8 - r.right;
    if (dx) { tip.style.translate = Math.round(dx) + 'px 0px'; tip.classList.add('shifted'); }
  }
  document.addEventListener('mouseover', fitTip);
  document.addEventListener('focusin', fitTip);
  // 特性发动时，让对应的特性标签闪一下
  function flashAbility(text, sn) {
    if (!sn || text.indexOf('发动') < 0) return;
    sn.sides.forEach(function (sd, i) {
      var n = sd.ability.n;
      if (n && n !== '无' && text.indexOf('【' + sd.name + '】的「' + n + '」') >= 0) {
        var tag = $('plate' + i).querySelector('.abil'); if (tag) restartAnim(tag, 'flash');
      }
    });
  }
  function addLog(text, cls) {
    var h = '<p class="' + cls + '">' + esc(text).replace(/【(.+?)】/g, '<b>$1</b>') + '</p>';
    app.logHTML += h;
    if (CAST.on) { CAST.log.push([text, cls || '']); CAST.all.push([text, cls || '']); if (CAST.all.length > 80) CAST.all.shift(); castQueue(); }
    var lg = $('log'); lg.insertAdjacentHTML('beforeend', h);
    while (lg.children.length > 160) lg.removeChild(lg.firstChild);
    lg.scrollTop = lg.scrollHeight;
  }

  async function play(evs) {
    for (var k = 0; k < evs.length; k++) {
      var e = battleEventView(evs[k], PV);
      try {   // 2026-10-26：某个事件播放出错时跳过它继续播，免得整场对战卡住
      switch (e.t) {
        case 'text': addLog(e.text, e.cls); renderSnap(e.snap); flashAbility(e.text, flipSnap(e.snap)); await wait(e.cls === 'turn' ? 120 : 300); break;
        case 'use':
          HSFX.moonCancel($('field'));
          renderSnap(e.snap);
          if (e.bomb) {
            var target = V(e.target === 0 || e.target === 1 ? e.target : 1 - e.side);
            var bomb = { a: 'bomb', i: target, m: e.move, ty: e.type, quick: !!app.fast };
            bombBurst($('field'), $('mon' + target), function () { if (window.HSAUDIO && HSAUDIO.battleFx) HSAUDIO.battleFx(bomb); }, bomb.quick);
            castFx(bomb); banner(e.move + '引爆', e.type); await wait(700);
          } else {
            var rammed = fxUse(e);
            if (!rammed) restartAnim($('mon' + V(e.side)), 'lunge' + V(e.side));
            banner(e.move, e.type);
            castFx({ a: 'use', i: V(e.side), m: e.move, ty: e.type, quick: app.fast || undefined });
            await wait(rammed && HSFX.tideMove(e.move) ? 700 : rammed && HSFX.swordMove(e.move) ? 100 : 450);
          }
          break;
        case 'land':
          renderSnap(e.snap);
          var landed = V(e.side);
          HSFX.statusLand($('field'), $('mon' + landed), e.type);
          castFx({ a: 'land', i: landed, m: e.move, ty: e.type });
          await wait(180); break;
        case 'hit':
          var impact = e.impact || {}, side = V(e.side), moonImpact = false;
          if (HSFX.swordMove(impact.move) && (e.amount > 0 || e.guarded)) {
            await HSFX.dragonSword($('field'), $('mon' + (1 - side)), $('mon' + side), app.fast);
          }
          if (HSFX.moonMove(impact.move) && (e.amount > 0 || e.guarded)) {
            moonImpact = await HSFX.moonStrike($('field'), $('mon' + (1 - side)), app.fast, e.crit);
          }
          renderSnap(e.snap);
          fxHit(e);
          var label = e.kind === 'fixed' ? '固伤' : e.kind || hitLabel(e);
          if (app.S && app.S.training && e.side === 1) renderStats();
          if (e.amount > 0) {
            restartAnim($('mon' + side), 'hit');
            var style = e.kind === 'fixed' ? 'fixed' : e.kind ? 'dot' : e.crit ? 'crit' : e.eff > 1 ? 'super' : e.eff > 0 && e.eff < 1 ? 'resist' : '';
            floatNum(side, label + '-' + e.amount, style, DOT_COLOR[e.kind]);
            if (!e.kind && !moonImpact) shakeField(!e.crit);
            castFx({ a: 'hit', i: side, n: e.amount, c: !!e.crit, kind: e.kind, lb: label, m: impact.move, ty: impact.type, bomb: impact.bomb, quick: app.fast || undefined });
          } else if (e.guarded) {
            HSFX.statusLand($('field'), $('mon' + side), e.impact && e.impact.type, true);
            castFx({ a: 'guard', i: side, m: impact.move, ty: impact.type, bomb: impact.bomb, quick: app.fast || undefined });
          }
          await wait(480); break;
        case 'cant': renderSnap(e.snap); floatNum(V(e.side), e.st + '无法行动', 'cant', CANT_COLOR[e.st]); await wait(420); break;
        case 'banner': renderSnap(e.snap); banner(e.text, e.type); castFx({ a: 'banner', i: V(e.side), m: e.text, ty: e.type }); await wait(650); break;
        case 'bossfx': renderSnap(e.snap); if (window.HSEV) window.HSEV('bossfx', { k: e.k }); await wait(120); break;   // BOSS特性第一次发动：揭晓
        case 'miss': HSFX.moonCancel($('field')); renderSnap(e.snap); fxMiss(e); castFx({ a: 'miss', i: V(e.side) }); floatNum(V(e.side), '未命中', 'miss'); await wait(380); break;
        case 'heal': renderSnap(e.snap); fxHeal(e); castFx({ a: 'heal', i: V(e.side), n: e.amount }); restartAnim($('mon' + V(e.side)), 'heal'); floatNum(V(e.side), '+' + e.amount, 'heal'); await wait(380); break;
        case 'withdraw':
          renderSnap(e.snap);
          var recalled = $('mon' + V(e.side)), recallText = V(e.side) ? '对手收回精灵' : '收回精灵';
          recalled.classList.remove('enter', 'ram0', 'ram1', 'lunge0', 'lunge1', 'hit', 'heal', 'withdrawing');
          recalled.style.setProperty('--withdraw-duration', app.fast ? '140ms' : '400ms'); void recalled.offsetWidth; recalled.classList.add('withdrawing');
          banner(recallText, '普通'); castFx({ a: 'banner', i: V(e.side), m: recallText, ty: '普通' }); await wait(440); break;
        case 'switch': $('mon' + V(e.side)).classList.remove('withdrawing'); renderSnap(e.snap); if (app.S && app.S.bgmAt && e.side === 1 && e.snap) { var swi = e.snap.sides[1].team.findIndex(function (x) { return x.active; }); if (app.S.bgmAt[swi]) bgm(app.S.bgmAt[swi]); } await wait(520); break;
        case 'throw': renderSnap(e.snap); castFx({ a: 'throw', i: 1 }); restartAnim($('mon1'), 'throw'); await wait(900); break;
        case 'harvest':
          renderSnap(e.snap);
          var reaped = V(e.side);
          var cleaved = HSFX.plutoSlash($('field'), $('mon' + reaped), true, app.fast);
          castFx({ a: 'harvest', i: reaped, quick: app.fast || undefined });
          if (cleaved) await wait(490);
          break;
        case 'faint': renderSnap(e.snap); await wait(650); break;
        case 'scene': renderSnap(e.snap); if (e.fx && window.HSEV) window.HSEV('bossfx', { k: e.fx }); await showScene(e.lines, e.brief); if (e.fx === 'past') bgm('tigerFinal'); else if (e.fx === 'rebirth') bgm('beforeEnd'); break;
        default: renderSnap(e.snap); await wait(60);
      }
      } catch (err) { try { console.error('[battle] 播放出错', e && e.t, err); } catch (e2) {} }
    }
    HSFX.moonCancel($('field'));
  }

  // 对战中的小剧情（比如困难泰戈尔复活时）：在战场上盖一层对话框，点一下翻到下一句（不点也会自己往下走）
  var SCENE_WHO = { tg: { name: '泰戈尔', img: 'tagore' }, cm: { name: '克莱门蒂', img: 'clementi' }, cb: { name: 'Cumber', src: 'images/characters/cumber_smile.webp' }, n: null };   // cb：第十九段决战玫瑰星云时插话
  function showScene(lines, brief) {
    return new Promise(function (done) {
      var f = $('field'), box = document.createElement('div'); box.className = 'bscene'; f.appendChild(box);
      var i = 0, timer = null;
      function next() {
        clearTimeout(timer);
        if (i >= lines.length) { box.remove(); done(); return; }
        var l = lines[i++], w = SCENE_WHO[l[0]];
        box.innerHTML = (w ? '<img class="bs-img" src="' + (w.src || SPRITES[w.img]) + '" alt="">' : '') + '<div class="bs-say' + (w ? '' : ' narr') + '">' + (w ? '<b>' + w.name + '</b>' : '') + '<p>' + esc(l[1]) + '</p><small>点击继续</small></div>';
        timer = setTimeout(next, brief ? (app.fast ? 1500 : 2600) : (app.fast ? 2200 : 4200));
      }
      box.addEventListener('click', next);
      next();
    });
  }
  var tab = 'moves';
  function quitLabel() {
    var S = app.S;
    return S && S.worldBoss ? '退出挑战' : S && S.training ? '结束训练' : document.body.classList.contains('battle-desktop') || S && S.wild ? '逃跑' : '认输';
  }
  function refreshControls() {
    var S = app.S; if (!S) return;
    var desktop = document.body.classList.contains('battle-desktop');
    $('tab-items').hidden = !S.items && !desktop;
    $('tab-items').disabled = !S.items;
    $('tab-team').hidden = !!S.training && !desktop;
    $('tab-team').disabled = !!S.training;
    if (!quitArmed || Date.now() - quitArmed >= 3000) $('btn-quit').textContent = quitLabel();
  }
  document.addEventListener('battlelayoutchange', refreshControls);
  function moveMatchupHTML(me, m, foe) {
    if (foe.concealed) return '';
    var type = mvType(me,m);
    if (hitBlocked(foe,type) && (m.cat !== '变化' || targetsFoe(m))) return '<span class="eff0">无法命中</span>';
    if (m.cat === '变化') return '';
    var n = effT(type,typesOf(foe));
    if (n === 0) return '<span class="eff0">无效 ×0</span>';
    if (m.fixedOnly) return '';
    return n > 1 ? '<span class="eff2">克制 ×' + n + '</span>' : n < 1 ? '<span class="eff0">抵抗 ×' + n + '</span>' : '';
  }
  function showTab(t) {
    tab = t; $('tab-moves').classList.toggle('on', t === 'moves'); $('tab-team').classList.toggle('on', t === 'team'); $('tab-items').classList.toggle('on', t === 'items');
    $('mgrid').hidden = t !== 'moves'; $('tgrid').hidden = t !== 'team'; $('igrid').hidden = t !== 'items';
  }
  function refreshCmd() {
    var S = app.S; if (!S) return;
    var me = act(S, PV), foe = S.hiddenEntry && S.hiddenEntry[1 - PV] && !S.over ? hiddenBattleMon() : act(S, 1 - PV), needMe = pvp ? !!(S.need && S.need[PV]) : S.needSwitch;
    var peerPick = pvp && S.need && S.need[1 - PV] && !needMe;   // 对方在选替补，我这边没事可做
    var lock = busy || !!S.over || !!(pvp && (pvp.waiting || peerPick));
    var usable = me.moves.some(function (m) { return m.pp > 0 && !moveBlocked(me, m); });
    var html = '';
    if (!usable) html = '<button type="button" class="mv" data-mi="-1"' + (lock || needMe ? ' disabled' : '') + ' style="--tc:' + TYPE_COLOR['普通'] + '"><span class="t1"><span class="mn">挣扎</span><span class="pp">PP —</span></span><span class="t2">' + tchip('普通') + '<span class="mv-kind">物攻</span><span class="mv-power">威力 ' + STRUGGLE.power + '</span>' + moveMatchupHTML(me, STRUGGLE, foe) + '</span><span class="md">' + STRUGGLE.d + '</span></button>';
    else me.moves.forEach(function (slot, i) {
      var m = liveMove(me, M[slot.n]), mt = mvType(me, m);
      html += '<button type="button" class="mv" data-mi="' + i + '"' + (lock || needMe || slot.pp <= 0 || moveBlocked(me, slot) ? ' disabled' : '') + ' style="--tc:' + TYPE_COLOR[mt] + '">' +
        '<span class="t1"><span class="mn">' + (i + 1) + '. ' + m.name + (moveBlocked(me, slot) ? '<span class="mv-blocked">（' + blockWhy(me, slot) + '）</span>' : '') + '</span><span class="pp">PP ' + slot.pp + '/' + slot.max + '</span></span>' +
        '<span class="t2">' + tchip(mt) + '<span class="mv-kind">' + m.cat + '</span><span class="mv-power">威力 ' + (m.power || '—') + '</span><span class="mv-extra">' + (m.pri ? ' · 先制+' + m.pri : '') + '</span>' +
        moveMatchupHTML(me, m, foe) + '</span>' +
        '<span class="md">' + esc(m.d) + '</span></button>';
    });
    $('mgrid').innerHTML = html;
    var locked = me.tm.noSwitch > 0 && !needMe;
    $('tgrid').innerHTML = S.sides[PV].team.map(function (t, k) {
      var s = SPMAP[t.id], dis = lock || t.fainted || k === S.sides[PV].active || locked;
      return '<button type="button" class="tm" data-ti="' + k + '"' + (dis ? ' disabled' : '') + '><img src="' + (t.img || SPRITES[t.id]) + '" alt="">' +
        '<span><span class="nm">' + esc(t.nick || s.name) + '</span> ' + tchips(s.types) +
        '<div class="hpbar"><i class="' + hpClass(t.hp, t.maxhp) + '" style="width:' + (t.hp / t.maxhp * 100) + '%"></i></div>' +
        '<span class="hpt">' + (t.fainted ? '已倒下' : k === S.sides[PV].active ? '出战中 · ' + t.hp + '/' + t.maxhp : t.hp + '/' + t.maxhp) + '</span></span></button>';
    }).join('');
    var its = S.items;
    refreshControls();
    if (!its && tab === 'items') showTab('moves');
    if (its) $('igrid').innerHTML = (S.endless ? Object.keys(its).filter(function (k) { return ITEMS[k]; }) : ITEM_ORDER).map(function (k) {   // 无尽作战：只列这次作战的能力和消耗品
      var it = ITEMS[k], n = its[k] || 0, cap = !!it.cap, dis = lock || needMe || n <= 0 || (cap && (!S.wild || S.wild.noCatch)) || (it.heal && me.hp >= me.maxhp) || (it.cure && !(me.st[it.cure] > 0)) || (it.pp && ppFull(me));
      var rate = cap && S.wild && S.wild.noCatch ? '<span class="rate">被瘴气污染，无法捕捉</span>' : cap && S.wild && n > 0 ? '<span class="rate">当前成功率约 ' + Math.round(catchChance(S, k) * 100) + '%</span>' : cap && !S.wild ? '<span class="rate">只能对野生精灵使用</span>' : '';
      return '<button type="button" class="tm it" data-it="' + k + '"' + (dis ? ' disabled' : '') + ' title="' + esc(it.d) + '">' + itemIcon(k) +
        '<span class="it-t"><b>' + it.name + '</b><span class="cnt">' + (S.endless && k.indexOf('ab_') === 0 ? (n > 0 ? '本场可发动' : '本场已发动') : '持有 ' + n) + '</span>' + rate + '</span></button>';
    }).join('');
    var hint = $('cmd-hint');
    hint.className = 'hint';
    if (S.over || busy) hint.textContent = '';
    else if ((pvp && pvp.waiting) || peerPick) hint.textContent = pvpClock();
    else if (needMe) { hint.textContent = '【' + (me.nick || SPMAP[me.id].name) + '】已倒下，请选择下一只出战的精灵'; hint.className = 'hint alert'; }
    else if (locked) hint.textContent = '受「傲慢」影响，' + me.tm.noSwitch + ' 回合内无法切换精灵';
    else hint.textContent = pvpClock();
    hint.hidden = !hint.textContent;
    $('btn-quit').disabled = !!S.over;
    if (!quitArmed || Date.now() - quitArmed >= 3000) $('btn-quit').textContent = quitLabel();
    if (needMe && !lock) showTab('team');
  }

  async function doTurn(pAct) {
    var S = app.S; if (busy || S.over || rankRosterDialog) return;
    if (pvp) { if (pvp.waiting) return; pvp.waiting = true; refreshCmd(); pvp.onAct(pAct); return; }
    if (remote) return rApply({ op: 'act', a: pAct });
    busy = true; refreshCmd();
    try {
      var evs = resolveTurn(S, [pAct, S.training ? { kind: 'pass' } : aiChoose(S)]);
      await play(evs);
      for (var cut = cutDue(); cut; cut = cutDue()) { renderSnap(snap(S)); await playCut(cut); }
    } catch (err) { try { console.error('[battle] 回合出错', err); } catch (e2) {} }
    busy = false; afterTurn();
  }
  function afterTurn() {
    var S = app.S; renderStats(); drawStars();
    renderSnap(snap(S));
    if (S.over) return showEnd();
    if (S.needCore) { busy = true; refreshCmd(); coreAsk(); return; }
    if (pvp ? S.need && S.need[PV] : S.needSwitch) showTab('team');
    refreshCmd();
  }
  /* 全员倒下、可以花 1 个圣晶石复活的对战（第十九段的玫瑰星云，2026-11-01）：问玩家复活还是放弃 */
  function coreAsk() {
    var old = $('core-ask'); if (old) old.remove();
    var n = window.HS_CORE ? HS_CORE() : 0, d = document.createElement('div'); d.className = 'core-ask'; d.id = 'core-ask';
    var S1 = app.S, free = S1.coreReplay ? 'replay' : S1.coreFree ? 'day' : '', ok = free || n > 0;   // 剧情回顾免费不限次；每天第一次免费
    var ask = S1.coreDaily && free ? '要复活并继续战斗吗？' : free === 'replay' ? '剧情回顾中，可以<b>免费</b>让全员复活、继续战斗。' : free === 'day' ? '今天还有 <b>1 次免费复活</b>机会，要让全员复活、继续战斗吗？' : '要用 <b>1 个圣晶石</b>让全员复活、继续战斗吗？';
    var hint = !free && !S1.coreDaily ? '<p class="hint">今天的免费复活已经用过了 · 持有圣晶石：' + n + ' 个</p>' : '';
    d.innerHTML = '<div class="ca-box" role="dialog" aria-label="全员复活"><b>你的精灵全部倒下了……</b><p>' + ask + '</p>' + hint +
      '<div class="ca-btns"><button type="button" class="btn ghost" data-cax="1">放弃</button><button type="button" class="btn primary" data-cago="1"' + (ok ? '' : ' disabled') + '>' + (free ? '免费复活' : n > 0 ? '用 1 个圣晶石复活' : '圣晶石不够了') + '</button></div></div>';
    $('field').appendChild(d);
    d.addEventListener('click', async function (e) {
      if (e.target.closest('[data-cago]')) {
        d.remove();
        if (remote) {
          busy = true; refreshCmd(); var S0 = app.S, r = await rCall({ op: 'core' }); if (app.S !== S0) return;
          if (!r.ok) { busy = false; addLog(r.err || '没能复活', 'bad'); afterTurn(); return; }
          if (r.acc && window.HS_ADOPT) HS_ADOPT(r.acc);
          app.S = r.S; await play(r.evs || []); busy = false; afterTurn(); return;
        }
        var fr = 0;
        if (app.S.coreReplay) fr = 1;
        else if (app.S.coreFree) {
          app.S.coreFree = 0;
          if (!(window.HS_USEFREECORE && HS_USEFREECORE())) { afterTurn(); return; }
          fr = 1;
        } else if (!(window.HS_USECORE && HS_USECORE())) { addLog('圣晶石不够了', 'bad'); afterTurn(); return; }
        await play(coreRevive(app.S, [], fr)); busy = false; afterTurn(); return;
      }
      if (e.target.closest('[data-cax]')) { d.remove(); addLog('你放弃了这场战斗。', 'bad'); busy = false; if (remote) rApply({ op: 'quit' }); else { app.S.over = 'lose'; app.S.quit = true; showEnd(); } }
    });
  }
  function applyRank(result) {
    var R = fixRank(app.rank), x = { from: R.r, fromDv: R.dv, fromStars: R.stars };
    if (result === 'win') {
      R.w++; R.stars++;
      if (R.r < KING && R.stars >= 3) {
        R.stars = 0;
        if (hasDiv(R.r) && R.dv > 1) { R.dv--; x.kind = 'up'; x.msg = '晋级成功，升入' + rankFull(R.r, R.dv); }
        else { R.r++; if (hasDiv(R.r)) R.dv = DIVS; else delete R.dv; x.kind = 'up'; x.msg = '晋级成功，进入' + rankFull(R.r, R.dv) + (hasDiv(R.r) ? '' : '段位'); }
      } else x.msg = R.r === KING ? '王者段位，星数 +1' : '星数 +1，再胜 ' + (3 - R.stars) + ' 局即可晋级';
    } else if (result === 'lose') {
      R.l++;
      if (R.stars > 0) { R.stars--; x.msg = '星数 −1'; }
      else if (hasDiv(R.r) && R.dv < DIVS) { R.dv++; R.stars = 2; x.kind = 'down'; x.msg = '降至' + rankFull(R.r, R.dv); }
      else if (R.r > 0) { R.r--; if (hasDiv(R.r)) R.dv = 1; else delete R.dv; R.stars = 2; x.kind = 'down'; x.msg = '降级至' + rankFull(R.r, R.dv) + (hasDiv(R.r) ? '' : '段位'); }
      else x.msg = '黑铁为最低段位，不再降级';
    } else x.msg = '平局，星数不变';
    if (R.r > (R.best || 0)) { R.best = R.r; if (hasDiv(R.r)) R.bestDv = R.dv; else delete R.bestDv; }
    else if (R.r === R.best && hasDiv(R.r) && R.dv < (R.bestDv || DIVS + 1)) R.bestDv = R.dv;
    if (R.r === KING) R.kingBest = Math.max(R.kingBest || 0, R.stars);   // 王者达到过的最高星数（社交名片里显示）
    x.to = R.r; x.toDv = R.dv; x.toStars = R.stars; saveRank(); return x;
  }
  function showEnd() { showEnd0(); castEnd($('end-title').textContent, $('end-sub').textContent); }
  var rewardOwner;
  function showRewards(lines, append) {
    if ($('battle').hidden || $('endcard').hidden || !lines.length) return false;
    var list = $('end-rewards');
    if (!append) list.replaceChildren();
    var start = list.children.length;
    list.insertAdjacentHTML('beforeend', lines.map(function (line) { return '<li>' + esc(line) + '</li>'; }).join(''));
    list.hidden = false;
    HSREWARD.reveal(list, 'li:nth-child(n+' + (start + 1) + ')', { combat:true, startIndex:start });
    return true;
  }
  function showEnd0() {
    var S = app.S, r = S.over;
    if (rewardOwner !== S) { rewardOwner = S; $('end-rewards').hidden = true; $('end-rewards').replaceChildren(); }
    bgmStop(1500);
    if (pvp) {
      var mine = r === 'draw' ? 'draw' : (r === 'win') === (PV === 0) ? 'win' : 'lose';
      $('end-title').textContent = mine === 'win' ? '胜利！' : mine === 'lose' ? '失败了' : '平局';
      $('end-sub').textContent = '与 ' + pvp.foe + (pvp.brawl ? ' 的精灵大乱斗' : ' 的 ' + (pvp.label || pvp.mode + 'v' + pvp.mode) + (/争霸赛/.test(pvp.label || '') ? '' : ' 切磋')) + ' · 共 ' + (S.turn - 1) + ' 回合' + (pvp.endNote ? ' · ' + pvp.endNote : '');
      $('btn-back').textContent = pvp.brawl ? '返回竞技对战' : '返回社交';
      $('end-rank').hidden = true; $('end-hid').hidden = true;
      $('btn-again').hidden = true;
      $('endcard').hidden = false; refreshCmd();
      if (!pvp.ended) { pvp.ended = true; if (pvp.onOver) pvp.onOver(mine); }
      return;
    }
    if (S.training) {
      var L = S.training.log, tot = L.reduce(function (a, x) { return a + x.amt; }, 0), turns = Math.max(0, S.turn - (S.training.t0 || 1));
      $('end-title').textContent = r === 'lose' ? '训练中断' : '训练结束';
      $('end-sub').textContent = (r === 'lose' ? '我方精灵倒下了 · ' : '') + '共 ' + turns + ' 回合 · 总伤害 ' + tot + ' · 平均每回合 ' + (turns ? Math.round(tot / turns) : 0);
      $('end-rank').hidden = true;
      $('btn-again').textContent = '重新开始训练'; $('btn-back').textContent = '回到训练设置'; $('btn-again').hidden = false;
      $('endcard').hidden = false; refreshCmd(); return;
    }
    $('btn-back').textContent = S.wild ? '返回' + S.wild.back : S.story ? (S.story.back ? '返回' + S.story.back : '继续剧情') : '回到背包'; $('btn-again').hidden = !!S.story;
    $('end-title').textContent = S.worldBoss ? r === 'win' ? '高地试炼完成' : '挑战未完成' : r === 'caught' ? '捕捉成功！' : r === 'flee' ? '顺利逃走了' : r === 'wild-fled' ? '稀有精灵逃走了' : r === 'spared' ? '手下留情' : r === 'win' ? '胜利！' : r === 'lose' ? '失败了' : '平局';
    var left = aliveIdx(S, 0).length;
    var wf = S.wild && act(S, 1);
    $('end-sub').textContent = S.wild ? (r === 'caught' ? '【' + (wf.nick || SPMAP[wf.id].name) + '】LV' + wf.lv + ' 已收入精灵仓库' : r === 'flee' ? '你带着精灵们离开了。' : r === 'spared' ? '野生的' + (wf.nick || SPMAP[wf.id].name) + '只剩最后一口气，逃走了' : r === 'win' ? '野生的' + (wf.nick || SPMAP[wf.id].name) + '倒下了，没能捕捉到它' : '你的精灵们都倒下了，先回去休整吧') + ' · 共 ' + (S.turn - 1) + ' 回合' : (S.story ? '与 ' + S.story.foe + ' 的对战 · 共 ' + (S.turn - 1) + ' 回合' : S.timeUp ? '达到 ' + MAX_TURNS + ' 回合上限，按剩余精灵数判定 · 你剩 ' + left + ' 只，对手剩 ' + aliveIdx(S, 1).length + ' 只' : '共 ' + (S.turn - 1) + ' 回合 · 你的背包还剩 ' + left + ' 只精灵能战斗');
    if (r === 'wild-fled') $('end-sub').textContent = '野生的' + (wf.nick || SPMAP[wf.id].name) + '在第 ' + (S.turn - 1) + ' 回合末溜走了。';
    if (S.worldBoss) $('end-sub').textContent = r === 'win' ? '本次造成 ' + S.worldBoss.damage + ' 点伤害 · 返回高地后查看奖励' : '本次不扣挑战次数，不结算伤害与奖励';
    // 账号精灵在这场战斗中领悟的隐藏技能
    var eh = $('end-hid'), got = []; eh.hidden = true; eh.innerHTML = '';
    if (S.story) S.sides[0].team.forEach(function (x) { (x.hqGot || []).forEach(function (n) { got.push({ u: x.u, mv: n, who: x.nick || SPMAP[x.id].name }); }); });
    if (got.length) {
      eh.hidden = false; eh.innerHTML = got.map(function (g) { return '【' + esc(g.who) + '】领悟了隐藏技能「' + esc(g.mv) + '」！'; }).join('<br>');
      if (!S.hidSent) { S.hidSent = 1; if (window.HSEV) window.HSEV('hidden', got); }
    }
    var rr = $('end-rank'); rr.hidden = !rankOn(); rr.innerHTML = '';
    if (rankOn()) {
      if (!S.rankApplied) { S.rankApplied = S.remote ? { from: app.rank.r, fromDv: app.rank.dv, fromStars: app.rank.stars, to: app.rank.r, toDv: app.rank.dv, toStars: app.rank.stars, msg: '这局作废了，段位不变' } : applyRank(r); }
      var x = S.rankApplied;
      rr.innerHTML = '<div class="er-row">' + rankBadge(x.from, x.fromDv) + starsHTML(x.fromStars, x.from) + '<span class="er-arrow">→</span>' + rankBadge(x.to, x.toDv) + starsHTML(x.toStars, x.to) + '</div>' +
        '<p class="er-msg ' + (x.kind === 'up' ? 'up' : x.kind === 'down' ? 'down' : '') + '">' + esc(x.msg) + '</p>' +
        '<p class="hint">对手阵容：' + S.sides[1].team.map(function (t) { return SPMAP[t.id].name; }).join('、') + '</p>';
    }
    $('btn-again').textContent = rankOn() ? '下一局 · 重新选择阵容' : '同样的背包再来一局';
    $('endcard').hidden = false;
    refreshCmd();
    // 剧情 / 野外 / 挑战 / BOSS这类对战（2026-10-18）：不再停在结束卡片上，直接结算，奖励面板马上弹出
    if (S.story) {
      if (!S.remote && !S.quit && r !== 'flee' && (!S.worldBoss || r === 'win') && !S.akaFortuneSettled && S.sides[0].akaFortune && window.HSEV) {
        S.akaFortuneSettled = true; HSEV('akaFortuneLocal', S.sides[0].akaFortune);
      }
      $('endcard').hidden = true; setTimeout(function () { if (app.S === S) $('btn-back').click(); }, 0); return;
    }
    if (!S.evSent) {
      S.evSent = 1;
      var awards = [];
      var em = window.HSEV ? window.HSEV('arena', { rank:rankOn(), result:r, quit:!!S.quit, srv:S.remote ? (S.srvRep || {}) : null, rewards:awards }) : null;
      if (em) S.evMsg = em;
      showRewards(awards);
    }
    if (S.evMsg) $('end-sub').textContent += ' · ' + S.evMsg;
  }

  $('mgrid').addEventListener('click', function (e) { var b = e.target.closest('[data-mi]'); if (b && !b.disabled) doTurn({ kind: 'move', i: +b.dataset.mi }); });
  $('tgrid').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-ti]'); if (!b || b.disabled || busy) return;
    var k = +b.dataset.ti, S = app.S;
    if (pvp) {
      if (pvp.waiting) return;
      if (S.need && S.need[PV]) { pvp.waiting = true; showTab('moves'); refreshCmd(); pvp.onRepl(k); }
      else { showTab('moves'); doTurn({ kind: 'switch', to: k }); }
      return;
    }
    if (S.needSwitch && remote) { showTab('moves'); rApply({ op: 'repl', k: k }); return; }
    if (S.needSwitch) {
      busy = true; refreshCmd();
      try { await play(playerReplace(S, k)); } catch (err) { try { console.error('[battle] 换人出错', err); } catch (e2) {} }
      busy = false; showTab('moves'); afterTurn();
    } else { showTab('moves'); doTurn({ kind: 'switch', to: k }); }
  });
  $('tab-moves').addEventListener('click', function () { showTab('moves'); });
  $('tab-team').addEventListener('click', function () { showTab('team'); });
  $('tab-items').addEventListener('click', function () { showTab('items'); });
  $('igrid').addEventListener('click', function (e) {
    var b = e.target.closest('[data-it]'); if (!b || b.disabled || busy || !app.S || !app.S.items) return;
    var k = b.dataset.it; if (!(app.S.items[k] > 0)) return;
    app.S.items[k]--; if (itemUsed) itemUsed(k);
    showTab('moves'); doTurn({ kind: 'item', key: k });
  });
  /* 联网对战里发表情：自己这边立刻显示，再通过 social.js 发给对方；观众也能看到。3 秒内只能发一个 */
  var emoteAt = 0;
  function spectatorEmote(user, id) {
    var emote = emoteOf(id), field = $('field');
    if (!emote || !user || !CAST.on || $('battle').hidden) return;
    var lane = field.querySelector('.spectator-emotes');
    if (!lane) {
      lane = document.createElement('div'); lane.className = 'spectator-emotes';
      lane.setAttribute('role', 'status'); lane.setAttribute('aria-live', 'polite'); field.appendChild(lane);
    }
    if (lane.children.length >= 3) lane.firstElementChild.remove();
    var bubble = document.createElement('span'), sender = document.createElement('b'), art = document.createElement('img');
    bubble.className = 'spectator-emote'; sender.textContent = '@' + user; sender.title = sender.textContent;
    art.src = emote.img; art.alt = emote.n;
    bubble.append(sender, art); lane.appendChild(bubble);
    setTimeout(function () { bubble.remove(); }, 3200);
  }
  function showEmote(i, id) {   // i：画面上的位置（0 下方的自己，1 上方的对手）
    var E0 = typeof emoteOf === 'function' ? emoteOf(id) : null; if (!E0) return;
    var mon = $('mon' + i); if (!mon) return;
    var old = mon.querySelector('.emote-bub'); if (old) old.remove();
    var b = document.createElement('div'); b.className = 'emote-bub' + (i === 0 ? ' flip' : '');   // 立绘差分都朝左：左边的自己翻过来，朝向对手
    b.innerHTML = '<img src="' + E0.img + '" alt="' + esc(E0.n) + '">';
    mon.appendChild(b); setTimeout(function () { b.remove(); }, 3200);
  }
  $('btn-emote').addEventListener('click', function (e) {
    e.stopPropagation(); var pop = $('emote-pop');
    if (pop.hidden) pop.innerHTML = EMOTES.map(function (x) { return '<button type="button" data-emote="' + x.id + '" title="' + esc(x.n) + '"><img src="' + x.img + '" alt="' + esc(x.n) + '"></button>'; }).join('');
    pop.hidden = !pop.hidden;
  });
  $('emote-pop').addEventListener('click', function (e) {
    e.stopPropagation(); var b = e.target.closest('[data-emote]'); if (!b || !pvp) return;
    if (Date.now() - emoteAt < 3000) { flashHint('表情发得太快了，稍等一下'); return; }
    emoteAt = Date.now(); $('emote-pop').hidden = true;
    showEmote(0, b.dataset.emote); castFx({ a: 'emote', i: 0, e: b.dataset.emote });
    if (pvp.onEmote) pvp.onEmote(b.dataset.emote);
  });
  document.addEventListener('click', function () { var p = $('emote-pop'); if (p) p.hidden = true; });
  function flashHint(t) { var h = $('cmd-hint'); if (h) { h.textContent = t; h.className = 'hint alert'; h.hidden = false; setTimeout(refreshCmd, 1500); } }
  $('btn-invite').addEventListener('click', function () { if (pvp && CAST.on && caster && !this.disabled) { this.disabled = true; caster('invite', {}); } });
  $('btn-speed').addEventListener('click', function () { app.fast = !app.fast; this.textContent = '动画：' + (app.fast ? '快速' : '正常'); this.setAttribute('aria-pressed', String(app.fast)); });
  $('btn-quit').addEventListener('click', function () {
    var b = this;
    if (busy || !app.S || app.S.over) return;
    if (app.S.training) { app.S.over = 'train'; showEnd(); return; }
    if (remote && app.S.wild) { addLog('你带着精灵们逃走了。', 'dmg'); rApply({ op: 'quit' }); return; }
    if (app.S.wild) { app.S.over = 'flee'; addLog('你带着精灵们逃走了。', 'dmg'); showEnd(); return; }
    if (pvp && Date.now() - quitArmed < 3000) { b.textContent = quitLabel(); quitArmed = 0; pvp.onQuit(); return; }
    if (remote && Date.now() - quitArmed < 3000) { quitArmed = 0; b.textContent = quitLabel(); addLog('你认输了。', 'bad'); rApply({ op: 'quit' }); return; }
    if (Date.now() - quitArmed < 3000) { app.S.over = 'lose'; app.S.quit = true; addLog('你认输了。', 'bad'); b.textContent = quitLabel(); showEnd(); return; }
    quitArmed = Date.now(); b.textContent = '再点一次确认';
    setTimeout(function () { b.textContent = quitLabel(); }, 3000);
  });
  $('btn-again').addEventListener('click', function () { if (rankOn()) { $('btn-back').click(); return; } $('log').innerHTML = ''; startBattle(); });
  $('btn-back').addEventListener('click', function () {
    closeRankRoster(false); $('btn-foe-team').hidden = true;
    bgmStop(400); castEnd('对战结束', '');
    if (pvp) {
      var done = pvp.onEnd; clearInterval(pvp.clock); pvp = null; PV = 0;
      app.screen = 'builder'; app.S = null; $('battle').hidden = true; $('builder').hidden = false; $('log').innerHTML = ''; $('btn-again').hidden = false; setFieldBg(null);
      shownIds = [null, null]; ['plate0', 'plate1'].forEach(function (id) { $(id).dataset.ready = ''; });
      if (done) done(); return;
    }
    if (app.S && app.S.story) {
      starOpt = null; drawStars();
      var endS = app.S, res = app.S.over, quit = !!app.S.quit, cb = storyEnd, seen = app.S.sides[0].team.map(function (x) { return !!x.seen; }), downs = app.S.sides[1].team.filter(function (x) { return x.fainted; }).map(function (x) { return { id: x.id, lv: x.lv }; }); storyEnd = null; itemUsed = null; remote = null; srvEnd = null;
      app.screen = 'builder'; app.S = null; $('battle').hidden = true; $('builder').hidden = false; $('log').innerHTML = ''; $('btn-again').hidden = false; setFieldBg(null);
      if (cb) cb(res, seen, downs, quit, endS); return;
    }
    remote = null;
    app.screen = 'builder'; app.S = null; $('statsbox').hidden = true; $('battle').hidden = true; $('builder').hidden = false; $('log').innerHTML = ''; renderMode(); renderBuilder();
  });
  document.addEventListener('keydown', function (e) {
    if (app.screen !== 'battle' || busy || !app.S || app.S.over || e.metaKey || e.ctrlKey) return;
    var n = +e.key; if (n >= 1 && n <= 4) { var b = $('mgrid').querySelector('[data-mi="' + (n - 1) + '"]'); if (b && !b.disabled) doTurn({ kind: 'move', i: n - 1 }); }
  });

  /* ---------------- 启动 & 热更新保留进度 ---------------- */
  function start(data) {
    try {
      if (data && data.app && data.app.loadout) {
        var d = data.app;
        if (d.mode) app.mode = d.mode;
        app.loadout = d.loadout; app.bag = d.bag; app.sel = d.sel || app.bag[0] || 'dragon'; app.fast = !!d.fast;
        $('btn-speed').textContent = '动画：' + (app.fast ? '快速' : '正常');
        $('btn-speed').setAttribute('aria-pressed', String(app.fast));
        if (d.screen === 'battle' && d.S) {
          app.S = d.S; app.screen = 'battle'; app.lastP = d.lastP;
          if (app.S.mode === 'rank') setFieldBg(BG.rankArena);
          $('builder').hidden = true; $('battle').hidden = false;
          $('log').innerHTML = d.logHTML || ''; app.logHTML = d.logHTML || '';
          renderSnap(snap(app.S), true); showTab(app.S.needSwitch ? 'team' : 'moves'); refreshCmd();
          if (app.S.over) showEnd();
          return;
        }
      }
    } catch (err) { /* 旧进度不兼容就从头开始 */ }
    renderMode(); renderBuilder();
  }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) {
    window.claude.hot.snapshot(function () {
      return { app: { mode: app.mode, loadout: app.loadout, bag: app.bag, sel: app.sel, fast: app.fast, screen: busy ? 'builder' : app.screen, S: busy ? null : app.S, lastP: app.lastP, logHTML: app.logHTML } };
    });
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
  else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
})();
