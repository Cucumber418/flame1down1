/* 生活技能按种族和真实进化阶段决定，个体等级由稳定编号派生。 */
var LIFE = (function () {
  'use strict';
  var SKILLS = {
    sow:{ name:'播种', icon:'🌱', detail:'在种植园的空田播种。' },
    water:{ name:'浇水', icon:'💧', detail:'为种植园到时间的作物浇水。' },
    fertilize:{ name:'施肥', icon:'🌾', detail:'为种植园作物施肥，提高 50% 产量。' },
    watch:{ name:'监督', icon:'📋', detail:'在基地展示时，提高场内全部精灵的训练经验。' },
    nurse:{ name:'保育', icon:'🥚', detail:'派驻保育仓时，加快所有孵化槽的孵化速度。' },
    smelt:{ name:'冶炼', icon:'🔥', detail:'派驻冶炼房时，加快冶炼速度。' },
    luck:{ name:'幸运', icon:'🍀', detail:'派驻冶炼房或种植园时，有概率使冶炼产出或每块田的收获翻倍。' }
  };
  var ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
  // 播种和浇水先由属性决定，其余是各精灵种族的专长。
  var APTITUDE = {
    dragon:{ watch:4 }, gorgon:{ nurse:2 }, squid:{ nurse:1 }, wind:{ watch:3 },
    pluto:{ watch:2 }, pede:{ watch:3 }, tagore:{ watch:4 }, hauris:{ nurse:3 },
    faraday:{ watch:3 }, moon:{ watch:2, nurse:2, luck:1 }, frost:{ nurse:3 }, wild:{ watch:2 },
    hephaestus:{ fertilize:1, watch:2, smelt:5 }, leigong:{ watch:2, smelt:2 }, inkarm:{ fertilize:1 },
    barren:{ fertilize:1 }, mush:{ fertilize:1, nurse:2 }, kaleo:{ fertilize:1, watch:2 },
    siren:{ nurse:4 }, bone:{ watch:2 }, aegis:{ watch:4, nurse:1, smelt:3 }, leafcat:{ nurse:3 },
    phantom:{ nurse:2 }, turkey:{ fertilize:1, nurse:1, smelt:2 }, cooper:{ nurse:3 },
    glen:{ fertilize:1, watch:4 }, barlow:{ sow:1, nurse:1 }, bali:{ nurse:4, luck:2 },
    clementi:{ watch:2, nurse:2, smelt:4 }, fate:{ watch:3, nurse:2, luck:3 }, odo:{ watch:3, smelt:2 },
    leiming:{ watch:2, nurse:2 }, tiago:{ watch:4 }, leibniz:{ watch:3, nurse:2 },
    firemouse:{ fertilize:1, smelt:3, luck:1 }, shroom:{ fertilize:1, nurse:3 }
  };
  function ranked(k) { return k === 'watch' || k === 'nurse' || k === 'smelt' || k === 'luck'; }
  function levelRoll(sid, u, k, base, max) {
    if (!Number.isInteger(u)) return Math.min(base, max);
    var key = sid + ':' + u + ':' + k, hash = 2166136261;
    for (var i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
    var chance = (hash >>> 0) % 10;
    return Math.min(max, Math.max(1, base + (chance === 0 ? -1 : chance === 1 ? 1 : 0)));
  }
  function skills(m, stage) {
    var s = m && SPMAP[m.sid];
    if (!s) return {};
    var R = Object.assign({}, APTITUDE[s.id]);
    if (s.types.indexOf('草') >= 0) R.sow = 1;
    if (s.types.indexOf('水') >= 0) R.water = 1;
    if (s.types.indexOf('火') >= 0 && !R.smelt) R.smelt = 1;
    var final = stage == null ? m.lv >= s.evo[evoLast(s)].lv : stage === evoLast(s);
    if (s.id === 'glen' && final) R.sow = 1;
    if (s.id === 'cooper' && final) R.water = 1;
    if (!Object.keys(R).length) R.watch = 1;
    if (R.watch) R.watch = levelRoll(s.id, m.u, 'watch', R.watch, R.nurse ? 4 : 5);
    if (R.nurse) R.nurse = levelRoll(s.id, m.u, 'nurse', R.nurse, 5 - (R.watch || 0));
    if (R.smelt) R.smelt = levelRoll(s.id, m.u, 'smelt', R.smelt, 5);
    if (R.luck) R.luck = levelRoll(s.id, m.u, 'luck', R.luck, Math.max(3, R.luck));
    return R;
  }
  return { SKILLS:SKILLS, ROMAN:ROMAN, ranked:ranked, skills:skills,
    level:function (m, k) { return skills(m)[k] || 0; },
    name:function (k, n) { return SKILLS[k].name + (ranked(k) ? ' ' + ROMAN[n] : ''); } };
})();
