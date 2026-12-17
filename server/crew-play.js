'use strict';

const A = require('./accounts');
const KEY = 'hs-account-v1';
const port = 'ship:鄂州';
const intro = ['school', 'river', 'jiuquan'];
const earth = {
  school:['earth:gate', 'earth:flag'], river:['earth:qiyi', 'earth:street', 'earth:bridge'],
  jiuquan:['earth:desert', 'earth:jslc', 'earth:tower']
};
const decks = { academy:'黄冈', storage:'荆门', tea:'天门', plant:'恩施', spa:'咸宁', xiaogan:'孝感' };
const localStory = ['board', 'academy', 'storage', 'tea', 'xiaogan', 'flora1', 'flora2', 'plant', 'spa', 'fl_chal', 'fl_chal2', 'flora3', 'flora4', 'flora5', 'flora6', 'flora7'];

function chooseMove(E, S, side, random = Math.random) {
  const me = E.act(S, side), foe = E.act(S, 1 - side);
  if (S.hiddenEntry?.[1 - side]) return { kind:'move', i:me.moves.findIndex(slot => slot.pp > 0 && !E.moveBlocked(me, slot)) };
  let best = -Infinity, index = -1;
  me.moves.forEach((slot, i) => {
    if (!slot.pp || !E.M[slot.n] || E.moveBlocked(me, slot)) return;
    const score = E.scoreMove(S, me, foe, E.liveMove(me, E.M[slot.n])) + random() * 8;
    if (score > best) { best = score; index = i; }
  });
  return { kind:'move', i:index };
}

function create(E, world, random = Math.random) {
  const agents = new Map();
  const pick = list => list[Math.floor(random() * list.length)];
  const wait = (min, max) => Math.floor(min + random() * (max - min));
  for (const profile of world.roster()) {
    const agent = { ...profile, next:0 };
    agents.set(agent.user, agent);
  }

  function tx(u, op, args = {}) { return A.crewRequest(u, 'POST', '/api/tx', { op, args }); }
  function pve(u, op, args = {}) { return A.crewRequest(u, 'POST', '/api/pve', { op, ...args }); }
  function save(u, acc) {
    return A.crewRequest(u, 'PUT', '/api/save', { owner:u.name, rev:u.save?.rev || 0, claims:[], data:{ ...u.save?.data, [KEY]:JSON.stringify(acc) } });
  }
  function label(agent, scene, text, duration = 30_000) {
    world.update(agent.user, { scene, label:text, until:Date.now() + duration });
    agent.label = text;
  }
  function setAccess(agent, acc) {
    const early = intro.find(site => !E.STY.done(acc, site));
    const board = E.STY.done(acc, 'board');
    const canVisit = key => {
      if (early) return earth[early].includes(key);
      if (!board) return key === port;
      if (!key.startsWith('field:')) return true;
      const region = E.PVE.regionById(key.split(':')[1]);
      if (region?.planet === 'kamble' && !E.STY.done(acc, 'kb1')) return false;
      if (region?.planet === 'pompeii' && !E.STY.done(acc, 'pp1')) return false;
      return !!region && E.PVE.regionOpen(acc, region);
    };
    const scene = world.position(agent.user);
    world.update(agent.user, { acc, canVisit, scene:canVisit(scene) ? scene : early ? pick(earth[early]) : port });
  }

  function storyPlace(site) {
    if (earth[site]) return pick(earth[site]);
    if (decks[site]) return 'ship:' + decks[site];
    if (site.startsWith('kb')) return 'field:kb_surf:0';
    if (site.startsWith('pp')) return 'field:pp_lava:0';
    if (site.startsWith('flora')) return /^flora[17]$/.test(site) ? 'field:salt:0' : 'field:forest:0';
    return port;
  }

  async function startBattle(agent, u, kind, args, scene, text) {
    const { data } = await pve(u, 'start', { kind, args });
    if (!data.S) return false;
    agent.battle = data;
    label(agent, scene, text, 35_000);
    return true;
  }
  async function turn(agent, u, acc) {
    const { S, bid, seq = 0 } = agent.battle;
    let op = 'act', fields = {};
    if (S.needSwitch) {
      op = 'repl'; fields.k = E.aliveIdx(S, 0).find(k => k !== S.sides[0].active);
    } else if (S.needCore) {
      op = S.coreFree || acc.items.g_core ? 'core' : 'quit';
    } else {
      const me = E.act(S, 0), foe = E.act(S, 1);
      const capsule = S.wild && !S.wild.noCatch && (acc.mons.length < 5 || !acc.mons.some(m => m.sid === foe.id)) &&
        ['cap3', 'cap2', 'cap1'].find(key => S.items?.[key]);
      const heal = me.hp < me.maxhp * .28 && ['pot200', 'pot100'].find(key => S.items?.[key]);
      if (capsule && (foe.hp < foe.maxhp * .55 || me.lv >= foe.lv + 7)) fields.a = { kind:'item', key:capsule };
      else if (heal) fields.a = { kind:'item', key:heal };
      else fields.a = chooseMove(E, S, 0, random);
    }
    const { data } = await pve(u, op, { ...fields, bid, seq:seq + 1 });
    if (op === 'core' && !data.ok) {
      const quit = await pve(u, 'quit', { bid, seq:seq + 1 });
      if (!quit.data.ok) throw new Error(quit.data.error || 'Failed to resolve battle');
    }
    agent.battle = data.S && !data.end && !data.S.over ? { ...data, seq:seq + 1 } : null;
    if (agent.battle) label(agent, null, agent.label, 35_000);
    if (data.end?.kind === 'story') {
      const key = data.end.rep.key, site = E.STY.SITE_OF[key];
      if (site && E.STY.fightAdvances(E.PVE.FIGHTS[key], data.end.res, data.end.quit)) {
        const fresh = A.loadUser(u.name), updated = JSON.parse(fresh.save.data[KEY]), pr = updated.story[site];
        if (pr && E.STORY_SCRIPT[site]?.[pr.at]?.battle === key) { pr.at++; await save(fresh, updated); }
      }
    }
  }

  async function advanceStory(agent, u, acc, site) {
    const pr = E.ACC.prog(acc, site);
    const place = agent.site === site ? world.position(agent.user) : storyPlace(site);
    agent.site = site;
    label(agent, place, '正在体验' + (intro.includes(site) || site === 'board' ? '序章' : '剧情'));
    const script = E.STORY_SCRIPT[site] || [];
    for (let i = pr.at || 0; i < script.length; i++) {
      const step = script[i];
      if (step.only && step.only !== pr.ch || step.res && step.res !== pr.bt) continue;
      if (step.choice) {
        pr.ch = pick(step.choice).k;
        pr.at = i + 1;
        return (await save(u, acc)).status === 200;
      }
      if (step.give && !pr.gave?.[step.give.id]) return (await tx(u, 'story', { a:'give', site, id:step.give.id })).data.ok;
      if (step.pay && !pr.paid?.[step.pay.id]) {
        if (Object.entries(step.pay.items).some(([key, n]) => (acc.items[key] || 0) < n)) {
          if (step.pay.gather) {
            const key = Object.keys(step.pay.items).find(k => (acc.items[k] || 0) < step.pay.items[k]);
            label(agent, place, '正在采集剧情道具');
            return (await tx(u, 'story', { a:'gather', site, k:key })).data.ok;
          }
          return false;
        }
        return (await tx(u, 'story', { a:'pay', site, id:step.pay.id })).data.ok;
      }
      if (step.needType) {
        const types = new Set(E.ACC.team(acc).flatMap(m => E.SPMAP[m.sid].types));
        if (![step.needType].flat().every(type => types.has(type))) return false;
      }
      if (step.check && !pr.checked?.[step.check]) return (await tx(u, 'story', { a:'checkType', site, id:step.check })).data.ok;
      if (step.battle && !E.STY.fightCleared(pr, step.battle)) {
        pr.at = i;
        if ((await save(u, acc)).status !== 200) return false;
        return startBattle(agent, A.loadUser(u.name), 'story', { site, key:step.battle }, place, '正在进行剧情对战');
      }
    }
    return (await tx(u, 'story', { a:'done', site })).data.ok;
  }

  async function wild(agent, u, acc) {
    const pool = ['grass', 'forest', 'kb_surf', 'kb_sea', 'pp_lava'].map(E.PVE.regionById).filter(R =>
      E.PVE.regionOpen(acc, R) && (R.planet === 'flora' || R.planet === 'kamble' && E.STY.done(acc, 'kb1') || R.planet === 'pompeii' && E.STY.done(acc, 'pp1')));
    if (!pool.length) return false;
    const R = pick(pool), si = pick(R.bgs.map((bg, i) => i).filter(i => E.PVE.sceneWild(R, i, R.bgs[i]))) ?? 0, bg = R.bgs?.[si] || '';
    const { data } = await pve(u, 'wild', { rid:R.id, si, bg, n:3 });
    const target = data.list?.find(m => !acc.mons.some(own => own.sid === m.sid)) || data.list?.[0];
    if (!target) return false;
    return startBattle(agent, u, 'wild', { id:target.id }, 'field:' + R.id + ':' + si, '正在' + R.name + '探索野生精灵');
  }

  function optionalActivities(agent, u, acc, now) {
    const plans = [], I = acc.items;
    function action(scene, title, op, args) {
      plans.push(async () => { label(agent, scene, title); return (await tx(u, op, args)).data.ok; });
    }
    const day = E.ACC.dayStr(now), mon = E.ACC.team(acc).find(m => m.lv < E.ACC.capLv(m));
    if (!acc.checkin?.days?.includes(day)) action(port, '正在签到', 'signin');
    if (acc.teacherVisit?.day !== day) action('earth:gate', '正在拜访张老师', 'teacherVisit');
    if ((I.cap1 || 0) < 3 && acc.energy >= E.ITEMS.cap1.price * 5) action('ship:荆门', '正在购买精灵捕捉装置', 'shop', { k:'cap1', n:5 });
    if (mon && acc.exp >= 500) action(null, '正在培养精灵', 'feed', { u:mon.u, amt:Math.min(acc.exp, 8000) });
    if (mon?.evFree >= 8) action(null, '正在分配学习力', 'ev', { u:mon.u, k:pick(['spa', 'atk', 'spe']), d:8 });
    if (acc.sum?.fsDay !== day && agent.friendSummonDay !== day) plans.push(async () => {
      agent.friendSummonDay = day;
      label(agent, port, '正在友情点召唤');
      return (await tx(u, 'summon', { pool:'friend', n:10, free:true })).data.ok;
    });
    if (I.g_core >= 10) action(port, '正在使用圣晶石召唤', 'summon', { pool:'saint', n:1 });
    const makeup = E.WARDROBE.STANDARD.find(o => o.coin === 'energy' && acc.energy >= o.price + 1500 && !E.WARDROBE.shopOwned(acc, o));
    if (makeup) action('ship:荆门', '正在选购装扮', 'wardrobe', { a:'buy', k:makeup.id, n:1 });
    const wearable = E.WARDROBE.SHOP_PARTS.filter(part => E.WARDROBE.owns(acc, part.id) && acc.outfit?.[part.slot] !== part.id);
    if (wearable.length) plans.push(async () => {
      const part = pick(wearable);
      acc.outfit = { ...acc.outfit, [part.slot]:part.id };
      label(agent, null, '正在搭配装扮');
      return (await save(u, acc)).status === 200;
    });
    if (E.STY.done(acc, 'tea') && acc.mons.length) {
      const slots = E.GROW.homeSlots(acc), free = slots.indexOf(null);
      const available = acc.mons.find(m => !slots.some(x => x?.u === m.u) && !E.GROW.inFarm(acc, m.u) && !E.GROW.inNursery(acc, m.u) && !E.GROW.inForge(acc, m.u));
      if (free >= 0 && available) action('home:' + u.name, '正在布置基地', 'home', { a:'put', slot:free, from:null, u:available.u });
      if (slots.some(x => x && now - x.t > 60 * 60_000)) action('home:' + u.name, '正在收获基地经验', 'home', { a:'reapAll' });
    }
    if (E.GROW.farmOpen(acc)) {
      const plots = Array.from({ length:E.GROW.farmN(acc) }, (_, i) => acc.farm?.plots?.[i]);
      const seed = E.GROW.SEED_SHOP.find(k => I[k] > 0);
      if (plots.some(p => p && E.GROW.farmReady(p, now))) action('ship:恩施', '正在收获作物', 'farm', { a:'harvestAll' });
      if (plots.some(p => !p)) {
        if (seed) action('ship:恩施', '正在播种', 'farm', { a:'plantAll', seed });
        else if (acc.energy >= E.GROW.SEED_PRICE * 5) action('ship:恩施', '正在购买种子', 'seedShop', { k:pick(E.GROW.SEED_SHOP), n:5 });
      }
      const ready = plots.findIndex(p => p && !E.GROW.farmReady(p, now) && now >= E.GROW.farmNextWater(p));
      if (ready >= 0) action('ship:恩施', '正在给作物浇水', 'farm', { a:'water', i:ready });
    }
    const slots = acc.nursery?.slots || [], essence = Object.keys(E.GROW.HATCH).find(k => I[k] > 0);
    const hatch = slots.findIndex(s => s && !E.GROW.hatchLeft(acc, s, now));
    if (hatch >= 0) action('room:nursery', '正在领取孵化的精灵', 'hatch', { a:'hatch', i:hatch });
    else if (essence && acc.mons.length < 80) {
      const slot = [0, 1, 2].find(i => !slots[i]);
      if (slot != null) action('room:nursery', '正在孵化精元', 'hatch', { a:'put', i:slot, k:essence });
    }
    const forge = acc.forge?.jobs || [], collected = forge.filter(j => j.until <= now).at(-1);
    if (collected) action('room:forge', '正在收取冶炼产出', 'forge', { a:'collect', through:collected.seq });
    else if (forge.length < 2) {
      const recipe = E.GROW.FORGE.find(r => r.id !== 'cap3' && Object.entries(r.need).every(([key, n]) => I[key] >= n));
      if (recipe) action('room:forge', '正在冶炼物资', 'forge', { a:'queue', id:recipe.id, n:1 });
    }
    const daily = E.QST.daily(acc, now).list.findIndex(t => !t.c && t.p >= E.QST.DAILY[t.id].n);
    if (daily >= 0) action(null, '正在领取每日任务奖励', 'daily', { i:daily });
    const quest = E.QST.WQ.find(q => !acc.quests?.[q.id] && E.QST.qReady(acc, q.id));
    if (quest) action(null, '正在领取世界任务奖励', 'quest', { id:quest.id });
    const line = E.ACC.team(acc).map(m => m.u);
    if (E.PVE.chalLevelOpen(acc, 'flora', 0) && line.length) plans.push(() => startBattle(agent, u, 'chal', { P:'flora', i:0, line }, 'field:grass:0', '正在挑战芙罗拉星关卡'));
    if (E.PVE.levelOpen(acc, 'tiger', 0, now) && E.ACC.team(acc).some(m => m.lv >= 40) && now - (agent.lastBoss || 0) > 10 * 60_000) plans.push(() => {
      agent.lastBoss = now;
      return startBattle(agent, u, 'boss', { k:'tiger', d:0 }, 'ship:武汉', '正在挑战泰戈尔');
    });
    if (E.STY.done(acc, 'xiaogan') && (!agent.lastRank || now - agent.lastRank >= 4 * 3600_000)) plans.push(async () => {
      agent.lastRank = now;
      if (!(await pve(u, 'draft')).data.ok) return false;
      return startBattle(agent, u, 'rank', { pick:random() < .5 ? 0 : 1 }, 'ship:孝感', '正在打竞技排位');
    });
    return plans;
  }

  async function step(agent, now = Date.now()) {
    const u = A.loadUser(agent.user) || A.createCrewUser(agent.user);
    if (!u.save) {
      const acc = E.ACC.newProfile(agent.name, agent.gender, now);
      const result = await save(u, acc);
      if (result.status !== 200) throw new Error(result.data.error);
      setAccess(agent, acc);
      label(agent, null, '正在阅读入学剧情');
      return wait(6500, 13_000);
    }
    const acc = JSON.parse(u.save.data[KEY]);
    setAccess(agent, acc);
    if (!agent.restored) {
      const { data } = await pve(u, 'resume');
      agent.restored = true;
      if (data.pending && data.S) { agent.battle = data; label(agent, null, '正在对战'); }
    }
    if (agent.battle) { await turn(agent, u, acc); return agent.battle ? wait(2000, 4800) : wait(8000, 18_000); }
    if (!acc.starter) { await tx(u, 'story', { a:'pick', sid:pick(E.STY.STARTERS) }); return wait(6000, 12_000); }
    const early = intro.find(site => !E.STY.done(acc, site));
    if (early) { await advanceStory(agent, u, acc, early); return wait(6500, 14_000); }
    if (!acc.introDone) {
      acc.introDone = true;
      await save(u, acc);
      label(agent, port, '刚登上荆楚号');
      return wait(6000, 15_000);
    }
    if (acc.mons.length > E.ACC.team(acc).length && E.ACC.team(acc).length < E.ACC.TEAM_SIZE && agent.teamCount !== acc.mons.length) {
      agent.teamCount = acc.mons.length;
      const team = E.ACC.team(acc).map(m => m.u);
      for (const m of acc.mons) if (!team.includes(m.u) && team.length < E.ACC.TEAM_SIZE) team.push(m.u);
      acc.teams[acc.active | 0] = team;
      if (!acc.card?.show?.length) acc.card = { ...acc.card, show:team.slice(0, 3) };
      await save(u, acc);
      label(agent, null, '正在调整精灵队伍');
      return wait(9500, 23_000);
    }
    const nextStory = [...localStory, 'kb1', 'kb2', 'kb3', 'kb4', 'kb5', 'kb6', 'kb7', 'kb8', 'pp1', 'pp2', 'pp3', 'pp4'].find(site =>
      !E.STY.done(acc, site) && E.STY.unlocked(acc, site) && (agent.retryStory?.[site] || 0) <= now);
    if (nextStory && (nextStory === 'board' || random() < .52)) {
      if (await advanceStory(agent, u, acc, nextStory)) return wait(7500, 18_000);
      (agent.retryStory ||= {})[nextStory] = now + 5 * 60_000;
    }
    const options = optionalActivities(agent, u, acc, now);
    if (E.STY.done(acc, 'flora1')) options.push(() => wild(agent, u, acc), () => wild(agent, u, acc));
    if (options.length && random() >= .18) await pick(options)();
    return agent.battle ? wait(1800, 4500) : wait(15_000, 46_000);
  }

  const queue = Array.from(agents.values());
  let active = 0, cursor = 0;
  function start(now = Date.now()) {
    for (const agent of agents.values()) {
      agent.next = now + wait(0, 60_000);
      try {
        const u = A.createCrewUser(agent.user);
        if (u.save?.data?.[KEY]) setAccess(agent, JSON.parse(u.save.data[KEY]));
        else label(agent, 'earth:gate', '准备入学');
      } catch (err) { console.error('读取船员存档失败', agent.user, err.message); }
    }
  }
  function tick(now) {
    for (let i = 0; i < queue.length && active < 8; i++) {
      const agent = queue[cursor];
      cursor = (cursor + 1) % queue.length;
      if (agent.next > now || agent.inMatch) continue;
      agent.next = Infinity;
      active++;
      step(agent, now).then(delay => { agent.next = Date.now() + delay; }).catch(err => {
        console.error('船员操作失败', agent.user, err.message);
        agent.next = Date.now() + 60_000;
      }).finally(() => { active--; });
    }
  }

  return { agents, start, step, tick };
}

module.exports = { create, chooseMove };
