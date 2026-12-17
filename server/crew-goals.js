'use strict';

const STYLES = [
  { story:.82, hunt:4, training:4, life:2, battle:2, explore:3 },
  { story:.54, hunt:11, training:3, life:2, battle:1, explore:4 },
  { story:.63, hunt:5, training:9, life:1, battle:5, explore:2 },
  { story:.56, hunt:4, training:3, life:9, battle:1, explore:2 },
  { story:.65, hunt:7, training:4, life:3, battle:2, explore:8 }
];

function weighted(items, weight, random) {
  const weights = items.map(weight);
  let roll = random() * weights.reduce((sum, n) => sum + n, 0);
  return items.find((_, i) => (roll -= weights[i]) < 0);
}

function openings(E, acc, combat = false) {
  return E.WILD_REGIONS.filter(R => R.pool && !R.record && E.PVE.regionOpen(acc, R) &&
    (combat || !E.PVE.regionFallen(acc, R)));
}

function newTarget(E, acc, agent, random, now, required = []) {
  const owned = new Set(acc.mons.map(m => m.sid));
  const regions = new Map(openings(E, acc)
    .filter(R => !(R.planet === 'flora' && E.PVE.spareActive(acc)))
    .map(R => [R.id, R]));
  const high = Math.max(1, ...E.ACC.team(acc).map(m => m.lv));
  const candidates = [];
  for (const sid of new Set(E.WILD_REGIONS.flatMap(R => [
    ...(E.WILD_POOLS[R.pool] || []), ...(R.bgs || []).flatMap(bg => E.WILD_SCENE[bg] || [])
  ]).map(m => m.sid))) {
    const species = E.SPMAP[sid];
    if (!species || owned.has(sid) || required.length && !species.types.some(t => required.includes(t))) continue;
    if ((agent.huntCooldown?.get(sid) || 0) > now && !required.length) continue;
    const routes = E.MON_SOURCES.wild(sid).filter(source => regions.has(source.rid));
    for (const source of routes) {
      const R = regions.get(source.rid);
      const spawns = source.bg ? E.WILD_SCENE[source.bg] : E.WILD_POOLS[R.pool];
      const spawn = spawns.find(m => m.sid === sid && m.w > 0);
      if (!spawn || spawn.lv[0] > high + 8 && !required.length) continue;
      candidates.push({ sid, source, difficulty:spawn.lv[0], weight:Math.sqrt(source.weight) * (spawn.lv[0] > high + 6 ? .25 : 1), attempts:0 });
    }
  }
  return weighted(candidates, target => target.weight, random);
}

function captureAction(E, S, wanted) {
  if (!wanted || !S.wild || S.wild.noCatch || S.wild.spare) return null;
  const me = E.act(S, 0), foe = E.act(S, 1);
  const key = ['cap3', 'cap2', 'cap1'].find(k => S.items?.[k] > 0);
  if (!key) return null;
  const moves = me.moves.flatMap((slot, i) => {
    if (slot.pp <= 0 || E.moveBlocked(me, slot) || !E.M[slot.n]) return [];
    const move = E.liveMove(me, E.M[slot.n]);
    const damage = E.estAttack(me, foe, move) / Math.max(.01, E.hitChance(me, foe, move));
    return damage > 0 && (move.mercy || damage < foe.hp * .72) ? [{ i, damage }] : [];
  }).sort((a, b) => b.damage - a.damage);
  if (foe.hp > foe.maxhp * .6 && S.turn <= 4 && me.hp > me.maxhp * .35 && moves.length) return { kind:'move', i:moves[0].i };
  return { kind:'item', key };
}

module.exports = { STYLES, weighted, openings, newTarget, captureAction };
