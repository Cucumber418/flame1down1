'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-admin-tools-'));
const data = path.join(temp, 'data'), backups = path.join(temp, 'backups');
fs.mkdirSync(data);
fs.mkdirSync(backups);
const salt = crypto.randomBytes(16).toString('hex'), password = 'private-local-test';
fs.writeFileSync(path.join(data, 'admin-account.json'), JSON.stringify({ salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') }));

async function freePort() {
  const listener = net.createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

async function run() {
  const port = await freePort();
  let adminPort = await freePort();
  while (port === adminPort) adminPort = await freePort();
  const env = { ...process.env, DATA_DIR: data, BACKUP_DIR: backups, PORT: String(port), ADMIN_PORT: String(adminPort) };
  const server = spawn(process.execPath, ['server/server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = once(server, 'close');
  try {
    await Promise.race([once(server.stdout, 'data'), closed.then(() => { throw new Error('Server exited early'); })]);
    async function api(port, route, body, headers = {}, method) {
      const res = await fetch('http://127.0.0.1:' + port + '/api/' + route, { method: method || (body === undefined ? 'GET' : 'POST'),
        headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie') };
    }
    const login = async () => {
      const a = await api(adminPort, 'admin/login', { user: 'Admin', pass: password });
      assert.equal(a.status, 200);
      return { Cookie: a.cookie.split(';')[0] };
    };
    const auth = await login(), unrelated = await login();
    const adm = (route, body, h = auth) => api(adminPort, 'admin/' + route, body, h);
    const playerPass = 'player-original-password';
    async function register(user, energy) {
      const a = { name: user, v: 1, next: 1, teams: [[]], mons: [], items: {}, exp: 0, energy, story: {}, introDone: true };
      const r = await api(port, 'register', { user, pass: playerPass, data: { 'hs-account-v1': JSON.stringify(a) } });
      assert.equal(r.status, 200);
      return { Authorization: 'Bearer ' + r.body.token };
    }
    const alpha = await register('Alpha', 150), beta = await register('Beta', 300);
    const archive = 'saves-20261211-120000-test.tar.gz';
    execFileSync('tar', ['-czf', path.join(backups, archive), '-C', temp, 'data']);
    const gamma = await register('Gamma', 200);
    async function save(h) { return (await api(port, 'me', undefined, h)).body.save; }
    async function acc(h) { return JSON.parse((await save(h)).data['hs-account-v1']); }
    async function mail(h, args) { return api(port, 'tx', { op: 'mail', args }, h); }
    async function change(h, name, energy) {
      const current = await save(h), a = JSON.parse(current.data['hs-account-v1']);
      a.energy = energy;
      current.data['hs-account-v1'] = JSON.stringify(a);
      assert.equal((await api(port, 'save', { owner: name, rev: current.rev, data: current.data }, h, 'PUT')).status, 200);
    }
    function draft(scope, user, attachments) {
      return { id: crypto.randomBytes(16).toString('hex'), scope, user, title: '测试主题', body: '第一行\n第二行', attachments };
    }
    assert.equal((await adm('mail/catalog', undefined, alpha)).status, 401);
    assert.equal((await api(port, 'admin/rollback/sources?scope=all', undefined, auth)).status, 403);
    const individual = draft('one', 'Alpha', [{ kind: 'items', key: 'g_core', count: 5 }, { kind: 'mons', key: 'glen', level: 20, count: 1 }]);
    const whole = draft('all', '', [{ kind: 'currencies', key: 'energy', count: 40 }, { kind: 'deco', key: 'd12', count: 1 }]);
    assert.equal((await adm('mail/send', draft('all', '', [{ kind: 'items', key: '__proto__', count: 1 }]))).status, 400);
    const sent = await adm('mail/send', individual);
    assert.equal(sent.body.count, 1);
    assert.equal((await adm('mail/send', individual)).body.already, true);
    assert.equal((await adm('mail/send', { ...individual, title: '不同内容' })).status, 400);
    const broadcast = await adm('mail/send', whole);
    assert.equal(broadcast.body.count, 3);
    assert.equal((await acc(alpha)).items.g_core, undefined);
    for (const h of [alpha, beta, gamma]) assert.equal((await mail(h, { a: 'sync' })).status, 200);
    assert((await acc(alpha)).mail.some(m => m.id === sent.body.id && m.body === individual.body && !m.got));
    assert(!(await acc(beta)).mail.some(m => m.id === sent.body.id));
    assert.equal((await mail(beta, { a: 'get', id: sent.body.id })).status, 400);
    assert.equal((await mail(alpha, { a: 'all' })).status, 200);
    const claimed = await acc(alpha);
    assert.equal(claimed.energy, 190);
    assert.equal(claimed.items.g_core, 5);
    assert.equal(claimed.mons.filter(m => m.sid === 'glen' && m.lv === 20).length, 1);
    assert.equal(claimed.baseInv.deco.d12, 1);
    assert.equal((await mail(alpha, { a: 'get', id: sent.body.id })).status, 400);
    assert((await acc(gamma)).mail.some(m => m.id === broadcast.body.id));

    await change(alpha, 'Alpha', 90);
    await change(beta, 'Beta', 80);
    assert.equal((await acc(alpha)).energy, 90);
    assert.equal((await acc(beta)).energy, 80);
    const names = await adm('rollback/sources?scope=one&user=Alpha');
    assert(names.body.sources.some(s => s.id === archive));
    assert(names.body.sources.some(s => s.id === 'previous'));
    const one = await adm('rollback/preview', { scope: 'one', user: 'Alpha', source: archive });
    assert.equal(one.body.count, 1);
    assert.equal((await adm('rollback/apply', { token: one.body.token }, unrelated)).status, 400);
    const applied = await adm('rollback/apply', { token: one.body.token });
    assert.equal(applied.body.count, 1);
    assert.equal((await adm('rollback/apply', { token: one.body.token })).body.checkpoint, applied.body.checkpoint);
    assert.equal((await api(port, 'me', undefined, alpha)).status, 401);
    async function reopen(user) {
      const r = await api(port, 'login', { user, pass: playerPass });
      assert.equal(r.status, 200);
      return { Authorization: 'Bearer ' + r.body.token };
    }
    assert.equal((await acc(await reopen('Alpha'))).energy, 150);
    assert.equal((await acc(beta)).energy, 80);
    const all = await adm('rollback/preview', { scope: 'all', source: archive });
    assert.equal(all.body.count, 2);
    assert.deepEqual(all.body.missing, ['Gamma']);
    assert.equal((await adm('rollback/apply', { token: all.body.token })).body.count, 2);
    assert.equal((await acc(await reopen('Beta'))).energy, 300);
    assert.equal((await acc(gamma)).energy, 200);
    const undo = await adm('rollback/preview', { scope: 'one', user: 'Alpha', source: applied.body.checkpoint });
    assert.equal((await adm('rollback/apply', { token: undo.body.token })).body.count, 1);
    assert.equal((await acc(await reopen('Alpha'))).energy, 90);
    assert(!fs.existsSync(path.join(data, 'admin-save-points', 'pending.json')));
    console.log('PASS targeted and broadcast mail, catalog and attachment validation, repeat-safe claims, single/all rollback, session scope and undo');
  } finally {
    server.kill();
    await closed;
  }
}

run().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(temp, { recursive: true, force: true }));
