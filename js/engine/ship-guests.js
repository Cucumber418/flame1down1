/* 舰内自由活动的船员按统一时间轮换。房间也属于轮换地点。 */
var SHIPGUESTS = (function () {
  'use strict';
  var HOUR = 3600000, BLOCK = 6 * HOUR;
  var places = {
    b:['鄂州','武汉','黄冈','神农架','荆州','荆门','room:b'],
    v:['鄂州','孝感','咸宁','荆门','天门','潜江','仙桃'],
    t:['鄂州','黄石','咸宁','十堰','恩施','神农架','天门','room:t'],
    y:['黄冈','咸宁','恩施','神农架','天门','潜江'],
    h:['孝感','仙桃','room:h'],
    mm:['武汉','孝感','黄冈','襄阳','仙桃'],
    jg:['武汉','随州','襄阳','宜昌','荆州'],
    r:['黄石','十堰','宜昌']
  };
  var durations = [[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]];
  function hash(s) {
    var value = 2166136261;
    for (var i = 0; i < s.length; i++) value = Math.imul(value ^ s.charCodeAt(i), 16777619);
    return value >>> 0;
  }
  var routes = {};
  Object.keys(places).forEach(function (key) {
    routes[key] = places[key].slice().sort(function (a, b) { return hash(key + '|' + a) - hash(key + '|' + b); });
  });
  function yiniaoSchedule(now) {
    var midnight = (Math.floor((now + 8 * HOUR) / (24 * HOUR)) + 1) * 24 * HOUR - 8 * HOUR;
    return { key:'yn', scene:'潜江', start:midnight - 4 * HOUR, end:midnight };
  }
  function visit(key, now) {
    if (key === 'yn') {
      var schedule = yiniaoSchedule(now);
      return now >= schedule.start ? schedule : null;
    }
    if (!Object.prototype.hasOwnProperty.call(routes, key)) return null;
    var route = routes[key], phase = (hash('phase|' + key) % 360) * 60000;
    var block = Math.floor((now + phase) / BLOCK), start = block * BLOCK - phase;
    var hours = durations[hash(key + '|' + block) % durations.length], slot = 0, end = start + hours[0] * HOUR;
    while (now >= end) { start = end; slot++; end += hours[slot] * HOUR; }
    var sequence = (block * hours.length + slot) % route.length;
    return { key:key, scene:route[(sequence + route.length) % route.length], start:start, end:end };
  }
  function all(now) {
    var visitors = Object.keys(routes).map(function (key) { return visit(key, now); }), yiniao = visit('yn', now);
    if (yiniao) visitors.push(yiniao);
    return visitors;
  }
  return { visit:visit, all:all, yiniaoSchedule:yiniaoSchedule };
})();
