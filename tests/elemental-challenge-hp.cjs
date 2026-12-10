'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const assert = require('node:assert/strict'), cp = require('child_process');

if (process.env.ELEMENTAL_HP_WORKER) {
  const A = require('../server/accounts'); require('../server/tx'); require('../server/pve');
  const server = http.createServer((q, r) => { if (!A.handle(q, r)) { r.statusCode = 404; r.end(); } });
  server.listen(0, '127.0.0.1', () => process.send(server.address().port));
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-elemental-hp-'));
  process.env.DATA_DIR = dir;
  const T = require('../server/tx'), E = T.engine(), P = E.PVE;
  const copy = x => JSON.parse(JSON.stringify(x)), now = Date.UTC(2026, 10, 30);
  function account() {
    const a = { v: 1, name: '元素挑战测试', introDone: true, next: 1, mons: [], teams: [[]], active: 0,
      story: {}, bosses: {}, permit: { n: 24, t: now }, items: {}, exp: 0, energy: 0 };
    for (const k of ['school', 'river', 'jiuquan', 'tiger', 'tiger2', 'flora1', 'flora6', 'flora7']) a.story[k] = { done: true };
    for (const k of Object.keys(P.BOSSES)) for (let d = 0; d < 3; d++) a.bosses[P.recKey(k, d)] = { wins: 1, tries: 1 };
    const m = E.ACC.newMon(a, 'barlow', 100, { now, rand: () => .5 });
    m.moves = ['纯净护盾', '能量弹']; a.teams[0] = [m.u];
    return a;
  }
  function bounds(type, difficulty) {
    if (type !== '地球') return [[300, 500], [700, 900], [1100, 1400]][difficulty];
    const original = [1600, 4000, 8000][difficulty] * .4;
    return [Math.round(original * .25), Math.round(original * .35)];
  }
  function checkTeam(type, difficulty, foes) {
    const [lo, hi] = bounds(type, difficulty);
    assert.equal(foes.length, type === '地球' ? 3 : 1);
    for (const m of foes) {
      assert.equal(m.boss.stRes, [.2, .4, .6][difficulty]);
      assert.equal(E.bossFxName(E.BOSS_FX.find(f => f.k === 'stRes'),m),'异常抗性'+['I','II','III'][difficulty]);
      assert(Number.isInteger(m.maxhp) && m.maxhp >= lo && m.maxhp <= hi, JSON.stringify({ type, difficulty, hp: m.maxhp, lo, hi }));
      if (m.hp != null) assert.equal(m.hp, m.maxhp);
    }
    assert.equal(new Set(foes.map(m => m.maxhp)).size, 1);
  }
  let worker, base, token;
  async function boot() {
    worker = cp.fork(__filename, [], { env: { ...process.env, ELEMENTAL_HP_WORKER: '1' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    const port = await new Promise((resolve, reject) => { worker.once('message', resolve); worker.once('error', reject); worker.once('exit', n => reject(new Error('worker exited ' + n))); });
    base = 'http://127.0.0.1:' + port;
  }
  async function stop() { if (worker) { const w = worker; worker = null; await new Promise(r => { w.once('exit', r); w.kill('SIGTERM'); }); } }
  async function api(route, body) {
    const r = await fetch(base + route, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, ...await r.json() };
  }
  const req = (op, args = {}) => api('/api/pve', { op, ...args, rules: T.RULES_VERSION });
  (async () => {
    const config = copy(P.EWK), bosses = copy(P.BOSSES);
    for (const type of P.EWK.types) for (let d = 0; d < 3; d++) {
      const values = [];
      for (const r of [0, .25, .5, .75, 1 - Number.EPSILON]) {
        let calls = 0;
        const st = P.MODES.ewk.start(account(), { t: type.t, d }, { now, rand: () => { calls++; return r; } });
        assert(!st.err, st.err); assert.equal(calls, 1); checkTeam(type.t, d, st.a);
        const S = E.newBattle(st.p, st.a); checkTeam(type.t, d, S.sides[1].team);
        assert.equal(S.sides[1].team[0].lv, P.EWK.lv[d].lv);
        assert.deepEqual(copy(S.sides[1].team[0].stats), copy(E.makeMon(st.a[0].id, st.a[0].moves, 1, P.EWK.lv[d].lv).stats));
        assert.deepEqual(copy(st.a[0].boss), copy(P.EWK.lv[d].boss));
        values.push(st.a[0].maxhp);
      }
      assert.equal(values[0], bounds(type.t, d)[0]); assert.equal(values.at(-1), bounds(type.t, d)[1]);
      assert(new Set(values).size > 1);
    }
    assert.deepEqual(copy(P.EWK), config); assert.deepEqual(copy(P.BOSSES), bosses);
    for (const [k, boss] of Object.entries(P.BOSSES)) for (let d = 0; d < boss.lv.length; d++) for (const mode of ['boss', 'weekly']) {
      const st = P.MODES[mode].start(account(), { k, d }, { now, rand: () => { throw new Error('BOSS HP must not roll'); } });
      assert(!st.err, st.err);
      assert.deepEqual(Array.from(st.a, m => m.maxhp), boss.lv[d].team ? Array.from(boss.lv[d].team, m => m.maxhp) : [boss.lv[d].hp]);
    }
    console.log('PASS six elemental challenges/all difficulties: exact bounds, one roll per battle, full starting HP, original Earth baseline, unchanged stats/effects/rewards and all BOSS/weekly BOSS HP');

    await boot(); const login = await api('/api/register', { user: 'elementaltest', pass: 'elemental-test-password', data: { 'hs-account-v1': JSON.stringify(account()) } });
    token = login.token; assert(token, login.error);
    for (const type of P.EWK.types) for (let d = 0; d < 3; d++) {
      const r = await req('start', { kind: 'ewk', args: { t: type.t, d, hp: 1, maxhp: 1, hpMul: .0001 } });
      assert(r.ok, JSON.stringify(r)); checkTeam(type.t, d, r.S.sides[1].team);
      const again = await req('resume'); assert.deepEqual(again.S, r.S);
      assert((await req('quit', { bid: r.bid, seq: 1 })).end);
    }
    let r = await req('start', { kind: 'ewk', args: { t: '地球', d: 2 } }); assert(r.ok);
    const bid = r.bid;
    r = await req('act', { bid, seq: 1, a: { kind: 'move', i: 0 } }); assert(r.ok && !r.end);
    const live = r.S;
    await stop(); await boot();
    r = await req('resume'); assert.equal(r.bid, bid); assert.deepEqual(r.S, live);
    assert((await req('quit', { bid, seq: 2 })).end);
    const rolls = new Set();
    for (let i = 0; i < 8; i++) {
      r = await req('start', { kind: 'ewk', args: { t: '火', d: 2 } }); assert(r.ok);
      checkTeam('火', 2, r.S.sides[1].team); rolls.add(r.S.sides[1].team[0].maxhp);
      assert((await req('quit', { bid: r.bid, seq: 1 })).end);
    }
    assert(rolls.size > 1);
    console.log('PASS live API: authoritative HP ignores client overrides, all six types/three difficulties, repeat challenges vary, resume and server restart retain exact generated HP');
  })().catch(e => { console.error(e); process.exitCode = 1; }).finally(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
}
