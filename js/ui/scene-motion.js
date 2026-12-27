/* 场景坐标以精灵脚底为准；地面轮廓描在原图上，再随 cover 裁切投影到屏幕 */
var SCENE_MOTION = (function () {
  'use strict';
  var floors = {
    fl_path: [[0,66],[40,58],[65,59],[100,73]], fl_beech: [[0,68],[50,60],[100,70]],
    fl_sun: [[0,66],[50,61],[100,68]], fl_maple: [[0,68],[50,61],[100,68]],
    fl_meadow: [[0,62],[100,62]], fl_lake: [[0,64],[100,63]], fl_horizon: [[0,70],[100,70]],
    fl_salt: [[0,50],[100,50]], fl_lab: [[0,73],[100,73]], fl_jungle: [[0,70],[100,70]],
    fl_village: [[0,83],[30,74],[65,69],[100,81]],
    kb_dock: [[0,95],[25,91],[50,82],[75,72],[100,63]],
    kb_isle: [[0,76],[100,76]], kb_shore: [[0,75],[50,79],[100,92]],
    pp_lake: [[0,76],[100,76]], pp_slag: [[0,74],[100,74]],
    pp_fort: [[0,83],[100,83]], pp_core: [[0,83],[100,83]], pp_court: [[0,79],[36,60],[100,61]],
    wh_snow: [[0,61],[100,61]], wh_ice: [[0,73],[100,73]], wh_deep: [[0,76],[100,76]],
    hl_castle: [[0,76],[35,69],[65,69],[100,78]],
    hl_cabin: [[0,76],[100,76]], hl_shop: [[0,77],[100,77]], hl_wonderland: [[0,72],[40,69],[75,67],[100,73]],
    hl_highland: [[0,69],[32,63],[58,58],[78,64],[100,71]],
    tea_p: [[0,79],[100,79]]
  };
  // 画面的地平线用原图坐标标注。飞船与地球受不同裁切时，按实际背景的显示位置投影。
  var mapFloors = {
    tower: [100, 91, 64, 59, 59, 59, 64, 91, 100],
    'ship:鄂州': [79, 64, 65, 64, 79],
    'ship:孝感': [53, 51, 50, 51, 53],
    'ship:武汉': [75, 67, 77, 67, 75], 'ship:黄冈': [90, 67, 61, 67, 90],
    'ship:黄石': [91, 82, 61, 79, 91], 'ship:咸宁': [80, 68, 58, 66, 82],
    'ship:随州': [80, 67, 71, 67, 80], 'ship:襄阳': [76, 68, 78, 68, 76],
    'ship:十堰': [91, 80, 62, 80, 91], 'ship:宜昌': [90, 78, 63, 78, 90],
    'ship:恩施': [94, 78, 62, 78, 94], 'ship:神农架': [84, 67, 61, 66, 84],
    'ship:荆州': [90, 75, 89, 75, 90], 'ship:荆门': [91, 74, 64, 74, 91],
    'ship:天门': [87, 73, 87, 73, 87], 'ship:潜江': [93, 75, 65, 85, 93], 'ship:仙桃': [89, 77, 61, 79, 89],
    'earth:gate': [86, 80, 80, 79, 83], 'earth:flag': [89, 90, 84, 93, 94],
    'earth:qiyi': [94, 93, 91, 91, 94], 'earth:street': [83, 72, 66, 73, 88],
    'earth:bridge': [100, 100, 100, 95, 82], 'earth:jslc': [92, 92, 88, 91, 92], 'earth:tower': 91,
    'earth:rome_colosseum': [90, 85, 88, 89, 93], 'earth:rome_forum': [94, 91, 92, 90, 94],
    'earth:rome_court': [95, 96, 96, 96, 95], 'earth:rome_vittorio_bridge': [100, 100, 59, 66, 78],
    'earth:edinburgh_princes_street': 94, 'earth:edinburgh_waverley': [91, 82, 89, 78, 77],
    'earth:edinburgh_docks': [100, 100, 99, 91, 78], 'earth:edinburgh_coastal_town': [87, 76, 74, 76, 83],
    'earth:edinburgh_the_mont': [88, 83, 67, 77, 90], 'earth:edinburgh_meadows': [84, 83, 79, 78, 77],
    'earth:edinburgh_hotpot': 89, 'earth:edinburgh_bs': [87, 78, 68, 75, 86],
    'earth:tenerife_district': [93, 86, 70, 83, 89], 'earth:tenerife_island': [91, 82, 72, 88, 95],
    'room:spa': [71, 61, 63, 69, 76], 'room:nursery': [68, 63, 62, 63, 68], 'room:forge': [74, 68, 67, 68, 74],
    'home:r1': [78, 63, 51, 61, 80], 'home:r2': [66, 53, 52, 68, 74],
    'home:r3': [94, 66, 55, 66, 94], 'home:r4': [82, 58, 43, 58, 85],
    'home:r5': [68, 53, 50, 53, 68], 'home:r6': [86, 65, 48, 65, 86],
    'home:r7': [74, 57, 55, 57, 74], 'home:r8': [93, 75, 46, 50, 72],
    'home:r9': [68, 60, 60, 56, 52], farm: [61, 56, 48, 55, 61]
  };
  var mapLimits = { 'earth:rome_vittorio_bridge': [100, 100, 67, 75, 94] };
  var water = ['kb_lookup','kb_shoal','kb_floor','kb_abyss','kb_temple','kb_dusk','kb_wave'];
  // 悬浮能力按形态登记，不把整个超能系或水系都当成会飞
  var hover = { hauris: true, faraday: true, moon: true, pluto: true, leigong: true,
    clementi: true, fate: true, phantom: true, frost: [0], leiming: [1], shroom: [2] };
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function key(bg) { return String(bg || '').replace(/_(mia|corrupt)$/, ''); }
  function flies(sid, stage) {
    var s = typeof SPMAP !== 'undefined' && SPMAP[sid], h = hover[sid];
    return !!((s && s.types && s.types.indexOf('飞行') >= 0) || h === true || (Array.isArray(h) && h.indexOf(stage | 0) >= 0));
  }
  function formSize(sid, stage) {
    if (sid === 'yellowear') return .66;
    var species = typeof SPMAP !== 'undefined' && SPMAP[sid];
    var last = species && species.evo ? species.evo.length - 1 : 0;
    stage = stage | 0;
    if (last && stage < last) return .48 + Math.max(0, stage) / last * .52;
    if (sid === 'odo') return 1.45;
    if (sid === 'glen') return 1.12;
    return 1;
  }
  function kind(sid, stage, bg) {
    var k = key(bg);
    if (water.indexOf(k) >= 0) return 'water';
    if (k === 'lt_field' || k === 'lt_jupiter') return 'space';
    return flies(sid, stage) ? 'air' : 'ground';
  }
  function lineY(points, x) {
    for (var i = 1; i < points.length; i++) if (x <= points[i][0]) {
      var a = points[i - 1], b = points[i]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
    }
    return points[points.length - 1][1];
  }
  function line(points, x, view) {
    if (view && view.w > 0 && view.h > 0 && view.iw > 0 && view.ih > 0) {
      var scale = (view.fit === 'contain' ? Math.min : Math.max)(view.w / view.iw, view.h / view.ih);
      var sw = view.iw * scale, sh = view.ih * scale;
      var dx = (view.w - sw) * (view.px == null ? .5 : view.px);
      var dy = (view.h - sh) * (view.py == null ? 1 : view.py);
      if (view.fit !== 'fill') {
        var original = (view.w * x / 100 - dx) / sw * 100;
        return lineY(points, view.flip ? 100 - original : original) * (sh / view.h) + dy / view.h * 100;
      }
    }
    return lineY(points, view && view.flip ? 100 - x : x);
  }
  function profile(shape) {
    return Array.isArray(shape) ? shape.map(function (y, i) { return [i * 100 / (shape.length - 1), y]; }) : [[0,shape],[100,shape]];
  }
  function walkBand(scene, bg, x, view) {
    var area = scene.split(':')[0], shape = mapFloors[scene] || mapFloors[area];
    if (area === 'field') return [kind('', 0, bg) === 'ground' ? floor(bg, x, view) : 31, 100];
    if (!shape) shape = area === 'room' ? [94, 80, 78, 79, 94] : 63;
    return [line(profile(shape), x, view), mapLimits[scene] ? line(profile(mapLimits[scene]), x, view) : 100];
  }
  function walkPath(from, to, view) {
    var path = [from], steps = Math.ceil(Math.abs(to.x - from.x) / 15);
    for (var i = 1; i < steps; i++) {
      var t = i / steps, x = from.x + (to.x - from.x) * t;
      var y = from.y + (to.y - from.y) * t;
      var band = view.band(x / view.width);
      path.push({ x:x, y:clamp(y, band[0], band[1]) });
    }
    path.push(to);
    return path;
  }
  function insideBody(point, body) {
    return ((point.x - body.x) / body.rx) ** 2 + ((point.y - body.y) / body.ry) ** 2 < 1;
  }
  function bodyRim(body, scale) {
    return Array.from({ length:12 }, function (_, i) {
      var angle = i * Math.PI / 6;
      return { x:body.x + Math.cos(angle) * body.rx * scale, y:body.y + Math.sin(angle) * body.ry * scale };
    });
  }
  function firstCollision(path, bodies) {
    for (var i = 1; i < path.length; i++) {
      var a = path[i - 1], b = path[i], first = 1;
      bodies.forEach(function (body) {
        var x = (a.x - body.x) / body.rx, y = (a.y - body.y) / body.ry;
        var dx = (b.x - a.x) / body.rx, dy = (b.y - a.y) / body.ry;
        var remaining = x * x + y * y - 1, along = x * dx + y * dy, length = dx * dx + dy * dy;
        if (remaining < 0) { first = 0; return; }
        var discriminant = along * along - length * remaining;
        if (along >= 0 || discriminant <= 0) return;
        first = Math.min(first, Math.max(0, (-along - Math.sqrt(discriminant)) / length));
      });
      if (first < 1) return { index:i, t:first };
    }
    return null;
  }
  function pathLength(path) {
    var total = 0;
    for (var i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i-1].x, path[i].y - path[i-1].y);
    return total;
  }
  function walkAround(from, to, view, bodies) {
    var direct = walkPath(from, to, view), hit = firstCollision(direct, bodies);
    if (!hit) return direct;
    var nodes = [from, to];
    bodies.forEach(function (body) {
      bodyRim(body, 1.13).forEach(function (p) {
        if (p.x < 0 || p.x > view.width) return;
        var band = view.band(p.x / view.width);
        p.y = clamp(p.y, band[0], band[1]);
        if (band[1] - band[0] > 3 && !bodies.some(function (other) { return insideBody(p, other); })) nodes.push(p);
      });
    });
    // 先尝试绕开障碍。窄到无法绕过时，在撞到之前停下。
    var paths = [[from]], costs = [0], visited = new Set();
    for (;;) {
      var current = -1, best = Infinity;
      costs.forEach(function (cost, i) { if (cost < best && !visited.has(i)) { current = i; best = cost; } });
      if (current < 0) break;
      if (current === 1) return paths[1];
      visited.add(current);
      nodes.forEach(function (node, i) {
        if (visited.has(i)) return;
        var part = walkPath(nodes[current], node, view), cost = best + pathLength(part);
        if (cost >= (costs[i] == null ? Infinity : costs[i]) || firstCollision(part, bodies)) return;
        costs[i] = cost; paths[i] = paths[current].concat(part.slice(1));
      });
    }
    var a = direct[hit.index - 1], b = direct[hit.index];
    var t = Math.max(0, hit.t - 2 / (Math.hypot(b.x - a.x, b.y - a.y) || 1));
    return direct.slice(0, hit.index).concat({ x:a.x + (b.x - a.x) * t, y:a.y + (b.y - a.y) * t });
  }
  function floor(bg, x, view) {
    return clamp(line(floors[key(bg)] || [[0,74],[100,74]], x, view), 8, 95);
  }
  function position(sid, stage, bg, x, y, view) {
    x = clamp(x, 8, 92);
    var mode = kind(sid, stage, bg), top = mode === 'ground' ? Math.max(30, floor(bg, x, view) + 1) : 30;
    // 保留各出生槽位的纵深和移动幅度，不把地面精灵挤在同一条线上
    return { x: x, y: top + clamp((y - 42) / 50, 0, 1) * (97 - top), kind: mode };
  }
  return { flies: flies, kind: kind, floor: floor, position: position, formSize: formSize, walkBand: walkBand, walkPath: walkPath,
    insideBody: insideBody, bodyRim: bodyRim, walkAround: walkAround };
})();
