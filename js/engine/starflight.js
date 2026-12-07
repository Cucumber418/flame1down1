/* Fixed-step simulation shared by the cockpit and reward settlement. */
var STARFLIGHT = (function () {
  'use strict';

  var WIDTH = 420, HEIGHT = 540, FPS = 30;
  var PILOTS = {
    bttp: { name:'Bttp', color:'#73eeff', hp:3, style:'收束激光', detail:'弹道集中，伤害 +15%' },
    vanber: { name:'Vanber', color:'#c6f992', hp:4, style:'常规子弹', detail:'机体强化，耐久 +1' },
    threego: { name:'Threego', color:'#ffd277', hp:3, style:'扩散弹', detail:'扇形扫射，偶尔射出爆炸弹' }
  };
  var SECTORS = [
    { name:'坎伯兰外围', sid:'squid', pattern:'潮汐环', color:'#66d8ff', hp:330, limit:26 },
    { name:'芙罗拉残骸带', sid:'barren', pattern:'逆旋花阵', color:'#fba1e8', hp:380, limit:29 },
    { name:'深空封锁线', sid:'odo', pattern:'交错光幕', color:'#ffc18a', hp:440, limit:32 }
  ];
  var BOSS_AT = 390, MAX_TICKS = SECTORS.reduce(function (total, sector) {
    return total + BOSS_AT + FPS * sector.limit;
  }, 0);

  function pilot(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(PILOTS, id) ? PILOTS[id] : null; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function random(s) {
    s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
    return s.seed / 4294967296;
  }
  function create(id, seed) {
    return {
      pilot:id, seed:seed >>> 0, tick:0, sector:0, age:0, score:0, kills:0, bosses:0, grazes:0, status:'flying',
      ship:{ x:WIDTH / 2, y:HEIGHT - 48, hp:PILOTS[id].hp, shield:0 },
      enemies:[], shots:[], bullets:[], sparks:[]
    };
  }
  function distance(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return dx * dx + dy * dy;
  }
  function moveShip(s, x, y, focus) {
    var ship = s.ship, pace = focus ? 2.6 : 5.2;
    var dx = x - ship.x, dy = y - ship.y;
    var span = Math.max(pace, Math.sqrt(dx * dx + dy * dy));
    ship.x = clamp(ship.x + dx * pace / span, 13, WIDTH - 13);
    ship.y = clamp(ship.y + dy * pace / span, 32, HEIGHT - 16);
    if (ship.shield) ship.shield--;
  }
  function fire(s) {
    var ship = s.ship;
    function shot(offset, dx, damage, bomb) {
      s.shots.push({ x:ship.x + offset, y:ship.y - 13, dx:dx, damage:damage, bomb:!!bomb });
    }
    if (s.pilot === 'bttp') {
      shot(-9, .3, 10.35); shot(9, -.3, 10.35);
    } else if (s.pilot === 'vanber') {
      shot(-9, 0, 9); shot(9, 0, 9);
    } else {
      shot(-10, -2.5, 6); shot(0, 0, 10); shot(10, 2.5, 6);
      if (random(s) < .09) shot(0, 0, 18, true);
    }
  }
  function spawn(s) {
    if (s.age < BOSS_AT && s.age >= 30 && (s.age - 30) % 66 === 0) {
      var wave = (s.age - 30) / 66, offset = Math.round(random(s) * 42) - 21;
      for (var i = 0; i < 3; i++) {
        var x = 70 + i * 140 + offset, hp = 22 + s.sector * 5;
        s.enemies.push({ x:x, startX:x, y:-18 - i * 12, hp:hp, max:hp, born:s.age,
          r:15, phase:wave * 1.7 + i, turns:0, delay:37 + i * 9 });
      }
    }
    if (s.age === BOSS_AT) {
      var max = SECTORS[s.sector].hp;
      s.enemies = [{ x:WIDTH / 2, y:-44, hp:max, max:max, born:s.age, r:39, boss:true, turns:0, delay:48 }];
    }
  }
  function emit(s, e, angle, speed, color, radius) {
    s.bullets.push({ x:e.x, y:e.y + e.r * .4, dx:Math.cos(angle) * speed, dy:Math.sin(angle) * speed,
      color:color, r:radius || 4, grazed:false });
  }
  function spread(s, e, angle, count, gap, speed, color) {
    for (var i = 0; i < count; i++) emit(s, e, angle + (i - (count - 1) / 2) * gap, speed, color);
  }
  function barrage(s, e, aim, color) {
    var n = e.turns, harder = e.hp <= e.max * .5;
    if (s.sector === 0) {
      if (n % 3 !== 2) {
        var count = harder ? 21 : 16;
        spread(s, e, Math.PI / 2 + n * .17, count, 2 * Math.PI / count, harder ? 2.8 : 2.2, color);
      } else spread(s, e, aim, harder ? 7 : 5, .16, 3.5, '#fff0a8');
      return harder ? 20 : 25;
    }
    if (s.sector === 1) {
      for (var ray = 0; ray < 3; ray++) {
        var angle = n * .26 + ray * Math.PI * 2 / 3;
        emit(s, e, angle, 3.35, color);
        if (harder) emit(s, e, Math.PI - angle, 2.6, '#93a7ff', 3);
      }
      if (n % 6 === 0) spread(s, e, aim, 5, .23, 3.9, '#ff87ac');
      return harder ? 6 : 8;
    }
    if (n % 4 === 0) {
      var gapX = clamp(s.ship.x + (n % 8 === 0 ? 48 : -48), 50, WIDTH - 50);
      for (var x = 12; x < WIDTH; x += 23) {
        if (Math.abs(x - gapX) > 45) emit(s, { x:x, y:26, r:5 }, Math.PI / 2, 3.4, color, 5);
      }
    } else {
      spread(s, e, aim + (n % 2 ? .18 : -.18), harder ? 9 : 7, .16, 3.4, '#ff8fa0');
      if (harder && n % 4 === 2) spread(s, e, Math.PI / 2, 13, .36, 2.25, '#9fddff');
    }
    return harder ? 17 : 22;
  }
  function enemyStep(s, e) {
    var life = s.age - e.born, color = SECTORS[s.sector].color;
    if (e.boss) {
      e.y = Math.min(105, e.y + 4);
      if (life > 38) e.x = WIDTH / 2 + (s.sector === 2 ? 116 : 84) * Math.sin((life - 38) * .023);
    } else {
      var drift = s.sector === 0 ? 26 : s.sector === 1 ? 39 : 53;
      e.x = e.startX + drift * Math.sin(life * .038 + e.phase);
      e.y += 2.35 + s.sector * .22;
    }
    if (life < e.delay || e.y < 18 || e.y > HEIGHT - 96) return;
    var aim = Math.atan2(s.ship.y - e.y, s.ship.x - e.x);
    e.delay += e.boss ? barrage(s, e, aim, color) : 68;
    if (!e.boss) spread(s, e, aim, 1 + s.sector, .26, 2.45 + s.sector * .34, color);
    e.turns++;
  }
  function trackShots(s) {
    s.shots = s.shots.filter(function (p) {
      p.x += p.dx; p.y -= p.bomb ? 10 : 14;
      if (p.y < -20 || p.x < -20 || p.x > WIDTH + 20) return false;
      var target = s.enemies.find(function (e) { return e.hp > 0 && distance(p, e) <= (e.r + 5) * (e.r + 5); });
      if (!target) return true;
      target.hp -= p.damage;
      if (p.bomb) {
        s.sparks.push({ x:p.x, y:p.y, r:75, ttl:16, color:PILOTS.threego.color });
        s.enemies.forEach(function (e) {
          if (e !== target && distance(p, e) < 75 * 75) e.hp -= 15;
        });
      }
      return false;
    });
  }
  function trackBullets(s) {
    var ship = s.ship;
    s.bullets = s.bullets.filter(function (b) {
      b.x += b.dx; b.y += b.dy;
      if (b.x < -24 || b.x > WIDTH + 24 || b.y < -30 || b.y > HEIGHT + 24) return false;
      if (ship.shield) return true;
      var d = distance(b, ship), hit = b.r + 4;
      if (d < hit * hit) {
        ship.hp--; ship.shield = 55;
        s.sparks.push({ x:ship.x, y:ship.y, r:44, ttl:16, color:'#ffa0ab' });
        return false;
      }
      if (!b.grazed && d < (hit + 10) * (hit + 10)) {
        b.grazed = true; s.grazes++; s.score += 12;
      }
      return true;
    });
  }
  function step(s, x, y, focus) {
    if (s.status !== 'flying') return;
    s.tick++; s.age++;
    moveShip(s, x, y, focus);
    s.sparks = s.sparks.filter(function (effect) { return --effect.ttl > 0; });
    spawn(s);
    if (s.tick % 5 === 0) fire(s);
    s.enemies.forEach(function (e) { enemyStep(s, e); });
    trackShots(s);
    var bossDown = false;
    s.enemies = s.enemies.filter(function (e) {
      if (e.hp <= 0) {
        s.sparks.push({ x:e.x, y:e.y, r:e.boss ? 105 : 30, ttl:16, color:SECTORS[s.sector].color });
        if (e.boss) {
          s.bosses++; bossDown = true;
          s.score += 1250 + s.sector * 450 + Math.max(0, 400 - (s.age - BOSS_AT));
        } else { s.kills++; s.score += 85 + s.sector * 15; }
        return false;
      }
      return e.y < HEIGHT + 30;
    });
    if (bossDown) {
      s.bullets = []; s.shots = [];
      if (s.bosses === SECTORS.length) {
        s.score += 1200 + (s.ship.hp === PILOTS[s.pilot].hp ? 650 : 0);
        s.status = 'clear';
      } else { s.sector++; s.age = 0; }
      return;
    }
    trackBullets(s);
    if (!s.ship.hp) s.status = 'lost';
    else if (s.age >= BOSS_AT + SECTORS[s.sector].limit * FPS) s.status = 'timeout';
  }
  function reward(score) {
    return { energy:score > 0 ? 80 + Math.floor(score / 18) : 0, exp:score * 5 };
  }

  // Entries contain the frame where an input changed, the target coordinates and the precision flag.
  function replay(id, seed, frames, inputs) {
    if (!pilot(id) || !Number.isInteger(frames) || frames < 1 || frames > MAX_TICKS ||
        !Array.isArray(inputs) || inputs.length < 1 || inputs.length > frames) return null;
    var last = -1;
    if (!inputs.every(function (p) {
      if (!Array.isArray(p) || p.length !== 4 || !p.every(Number.isInteger) ||
          p[0] <= last || p[0] >= frames || p[1] < 0 || p[1] > WIDTH ||
          p[2] < 0 || p[2] > HEIGHT || (p[3] !== 0 && p[3] !== 1)) return false;
      last = p[0];
      return true;
    }) || inputs[0][0] !== 0) return null;
    var s = create(id, seed), next = 0, p;
    while (s.tick < frames && s.status === 'flying') {
      if (next < inputs.length && inputs[next][0] === s.tick) p = inputs[next++];
      step(s, p[1], p[2], p[3]);
    }
    if (s.tick !== frames || s.status === 'flying') return null;
    return Object.assign({ pilot:id, score:s.score, kills:s.kills, bosses:s.bosses, grazes:s.grazes,
      status:s.status, hp:s.ship.hp }, reward(s.score));
  }

  function transaction(acc, a, env) {
    var fail = function (err) { return { ok:false, err:err }; };
    if (!acc.introDone || !acc.story || !acc.story.board || !acc.story.board.done) return fail('登上荆楚号后才可使用训练机。');
    var rec = acc.starflight || {};
    if (a.a === 'start') {
      if (!pilot(a.pilot)) return fail('请先选择飞机。');
      if (rec.ticket && env.now - rec.ticket.at < 750) return fail('训练机正在准备，请稍等。');
      var seed = (env.rand() * 4294967296) >>> 0;
      rec.ticket = { id:env.now.toString(36) + '-' + seed.toString(36), at:env.now, seed:seed, pilot:a.pilot };
      acc.starflight = rec;
      return { ok:true, ticket:rec.ticket };
    }
    if (a.a !== 'finish') return fail('不支持的训练操作。');
    if (rec.last && rec.last.id === a.id) return { ok:true, result:rec.last.result };
    var ticket = rec.ticket;
    if (!ticket || ticket.id !== a.id || env.now - ticket.at > 60 * 60 * 1000) return fail('这局训练已失效，请重新出击。');
    if (!Number.isInteger(a.frames) || env.now - ticket.at + 300 < a.frames * 1000 / FPS) return fail('训练尚未结束。');
    var result = replay(ticket.pilot, ticket.seed, a.frames, a.inputs);
    if (!result) return fail('无法核对这局训练记录。');
    acc.energy = (acc.energy || 0) + result.energy;
    acc.exp = (acc.exp || 0) + result.exp;
    if (result.score > (rec.best && rec.best.score || 0)) {
      rec.best = { score:result.score, pilot:result.pilot, at:env.now };
    }
    rec.last = { id:ticket.id, result:result };
    delete rec.ticket;
    return { ok:true, result:result };
  }
  return { WIDTH:WIDTH, HEIGHT:HEIGHT, FPS:FPS, PILOTS:PILOTS, SECTORS:SECTORS, MAX_TICKS:MAX_TICKS,
    create:create, step:step, replay:replay, transaction:transaction };
})();
if (typeof module !== 'undefined') module.exports = STARFLIGHT;
