'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../server/tx').engine();

const fataMoves = ['幻影蜃楼', '幻龙之舞', '幻像迷踪', '幻法强念'];
const foeMoves = ['迷之微笑', '龙爪', '磨刀'];
const pass = { kind: 'pass' };
const move = i => ({ kind: 'move', i });
const active = (S, i = 0) => E.act(S, i);
function battle() {
  const S = E.newBattle([{ id: 'fata', lv: 100, moves: fataMoves }, { id: 'barlow', lv: 100, moves: ['撞击'] }],
    [{ id: 'leaf', lv: 100, moves: foeMoves }, { id: 'squid', lv: 100, moves: foeMoves }]);
  for (const { team } of S.sides) for (const mon of team) { mon.hp = mon.maxhp = 2000; }
  for (const mon of S.sides[1].team) mon.moves[0].pp = 40;
  E.RNG = () => .25;
  return S;
}
function turn(S, p, a) { return E.resolveTurn(S, [p, a]); }
function hit(S, n, i = 0, slot = -1) { return E.useMove(S, [], i, E.M[n], slot); }

const species = E.SPMAP.fata;
assert.deepEqual(Array.from(species.types), ['超能', '龙']);
assert.deepEqual(Array.from(species.evo, x => x.no), ['092', '093']);
assert.deepEqual({ ...species.base }, { hp: 101, atk: 103, def: 80, spa: 74, spd: 80, spe: 106 });
assert.equal(species.ability.n, '幻蜃');
for (const [lv, name, art, bio] of [
  [1, '法塔', 'images/pre_sprites/fata_s1_frame.svg', '不满于龙之庭的束缚，启程在宇宙中漂游。'],
  [30, '法塔魔伽', 'images/sprites/fata_frame.svg', '以不休的迅捷避开纷争，以绚彩的幻象在宇宙中舞动。']
]) {
  const form = E.ACC.form({ sid: 'fata', lv });
  assert.equal(form.name, name);
  assert.equal(form.d, bio);
  assert.equal(form.img, art);
  assert(fs.existsSync(path.join(__dirname, '..', form.img)));
}
assert.deepEqual(Array.from(species.moves), ['龙爪', '幻刃', '磨刀', '龙息', '驱使念力', '白雾', '龙尾猛扫', '幻龙之舞', '幻影蜃楼']);
assert.equal(E.moveName('幻术', 'fata'), '驱使念力');
assert.equal(E.moveName('幻术', 'hauris'), '幻术');
assert.deepEqual(Array.from(species.hidden), ['幻像迷踪', '幻法强念']);
for (const mv of species.moves) assert(E.M[mv] && !E.M[mv].hidden, mv);
for (const mv of species.hidden) assert(E.M[mv].hidden, mv);
for (const [level, count] of [[30, 7], [35, 8], [40, 9], [49, 9], [50, 11]]) {
  const available = E.ACC.avail('fata', level, []);
  assert.deepEqual(Array.from(available), Array.from(species.moves.concat(species.hidden).slice(0, count)));
}
assert.equal(E.M['龙爪'].power, 50);
assert.equal(E.M['幻刃'].power, 60);

for (const fast of [true, false]) {
  const S = battle();
  active(S).stats.spe = fast ? 1000 : 1;
  const trace = [];
  for (let round = 0; round < 4; round++) {
    const hp = active(S).hp;
    const pp = Array.from(active(S, 1).moves, slot => slot.pp);
    turn(S, round ? pass : move(0), move(0));
    trace.push([hp === active(S).hp, pp.map((before, i) => before - active(S, 1).moves[i].pp)]);
    assert.equal(active(S).perm.fataDodgePool || 0, 0);
  }
  // A single dodge of 137 damage empties the pool once and drains every move by one.
  const dodge = [true, [2, 1, 1]], hit = [false, [1, 0, 0]];
  assert.deepEqual(trace, fast ? [dodge, dodge, hit, hit] : [hit, dodge, dodge, hit]);
}

let S = battle();
active(S).stats.spe = 1000;
E.RNG = () => .55;
turn(S, move(0), move(0));
assert(active(S).hp < 2000);
assert.equal(active(S, 1).moves[0].pp, 39);

S = battle();
active(S).hp = 1;
active(S).fx.shield = 500;
active(S, 1).fx.sureCrit = 1;
hit(S, '幻影蜃楼');
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S, 1).moves[0].pp, 38);
assert.equal(active(S).hp, 1);
assert.equal(active(S).fx.shield, 500);
assert.equal(active(S, 1).fx.sureCrit, 1);
assert.equal(active(S, 1).moves[1].pp, E.M['龙爪'].pp - 1);

S = battle();
E.RNG = () => 0;
let foe = active(S, 1);
foe.lv = 24;
hit(S, '幻影蜃楼');
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).perm.fataDodgePool, 24);
assert.equal(foe.moves[0].pp, 39);
assert.equal(foe.moves[1].pp, E.M['龙爪'].pp);
assert(E.snap(S).sides[0].chips.some(c => c.h.startsWith('幻蜃') && c.d.includes('24/50')));
E.doSwitch(S, [], 0, 1, false);
E.doSwitch(S, [], 0, 0, false);
assert.equal(active(S).perm.fataDodgePool, 24);
foe.lv = 26;
foe.moves[0].pp = 1;
foe.moves[2].pp = 0;
hit(S, '幻影蜃楼');
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).perm.fataDodgePool, 0);
assert.deepEqual(Array.from(foe.moves, slot => slot.pp), [0, E.M['龙爪'].pp - 1, 0]);
assert(E.snap(S).sides[0].chips.some(c => c.h.startsWith('幻蜃') && c.d.includes('0/50')));

S = battle();
foe = active(S, 1);
foe.boss = { ppInf: true };
hit(S, '幻影蜃楼');
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).perm.fataDodgePool, 0);
assert.deepEqual(Array.from(foe.moves, slot => slot.pp), [40, E.M['龙爪'].pp, E.M['磨刀'].pp]);

S = battle();
active(S).stages.eva = 3;
E.RNG = () => .9;
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).hp, 2000);
assert.equal(active(S, 1).moves[0].pp, 38);
assert.equal(active(S, 1).moves[1].pp, E.M['龙爪'].pp - 1);

S = battle();
active(S, 1).stages.acc = -3;
E.RNG = () => .9;
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).hp, 2000);
assert.equal(active(S).perm.fataDodgePool || 0, 0);
assert.equal(active(S, 1).moves[0].pp, 39);

S = battle();
active(S).stages.spe = 1;
turn(S, move(1), pass);
assert.equal(active(S).stages.spe, 2);
assert.equal(active(S).stages.atk, 0);
turn(S, move(1), pass);
assert.equal(active(S).stages.spe, 2);
assert.equal(active(S).stages.atk, 1);
active(S).stages.spe = 3;
turn(S, move(1), pass);
assert.equal(active(S).stages.spe, 3);
assert.equal(active(S).stages.atk, 2);

S = battle();
active(S, 1).hp = 1;
hit(S, '幻像迷踪');
assert(active(S, 1).fainted);
E.doSwitch(S, [], 1, 1, false);
hit(S, '迷之微笑', 1, 0);
assert(active(S).hp < 2000);
E.endOfTurn(S, []); S.turn++;
const after = active(S).hp;
E.RNG = () => .49;
hit(S, '迷之微笑', 1, 0);
assert.equal(active(S).hp, after);
E.endOfTurn(S, []); S.turn++;
hit(S, '迷之微笑', 1, 0);
assert(active(S).hp < after);

S = battle();
hit(S, '幻法强念');
hit(S, '幻法强念');
assert.equal(active(S, 1).stages.atk, 2);
assert.equal(active(S, 1).stages.spa, 2);
assert.equal(active(S, 1).perm.mindMark, true);
assert(E.snap(S).sides[1].chips.some(c => c.h === '念控印记' && c.d.startsWith('【印记】')));
E.doSwitch(S, [], 1, 1, false);
E.doSwitch(S, [], 1, 0, false);
assert(active(S, 1).perm.mindMark);
assert.equal(active(S, 1).stages.atk, 0);
active(S, 1).hp = 1;
hit(S, '幻像迷踪');
assert.equal(active(S).stages.atk, 1);
assert.equal(active(S).stages.spa, 1);
assert(!active(S, 1).perm.mindMark);

S = battle();
hit(S, '幻法强念');
E.doSwitch(S, [], 0, 1, false);
active(S, 1).hp = 1;
hit(S, '撞击');
assert.equal(active(S).stages.atk, 1);
assert.equal(active(S).stages.spa, 1);

console.log('PASS Fata: forms and portraits, move replacement, evasion and PP, speed threshold, KO evasion, and persistent non-stacking Mind Mark');
