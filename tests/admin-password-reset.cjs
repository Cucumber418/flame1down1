'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { spawn, execFileSync } = require('node:child_process');
const WebSocket = require('../server/node_modules/ws');

const root = path.resolve(__dirname, '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-admin-'));
const env = { ...process.env, DATA_DIR: data };
const adminPass = 'test-console-password';

async function freePort() {
  const listener = net.createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

function bootstrap(input) {
  return execFileSync(process.execPath, ['server/admin-bootstrap.js'], { cwd: root, env, input, encoding: 'utf8' });
}

async function run() {
  const publicKey = Buffer.from(bootstrap('').match(/FLAME_ADMIN_BOOTSTRAP_PUBLIC_KEY=(\S+)/)[1], 'base64');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(adminPass, salt, 64).toString('hex');
  const envelope = crypto.publicEncrypt({ key: crypto.createPublicKey({ key: publicKey, type: 'spki', format: 'der' }), oaepHash: 'sha256' },
    Buffer.from(JSON.stringify({ salt, hash }))).toString('base64');
  assert.match(bootstrap(envelope), /Admin 已创建/);
  assert(!fs.existsSync(path.join(data, 'admin-bootstrap-key.pem')));
  assert.match(bootstrap(envelope), /账号已创建/);

  const port = await freePort();
  let adminPort = await freePort();
  while (port === adminPort) adminPort = await freePort();
  const server = spawn(process.execPath, ['server/server.js'], {
    cwd: root, env: { ...env, PORT: String(port), ADMIN_PORT: String(adminPort) }, stdio: ['ignore', 'pipe', 'inherit']
  });
  const closed = once(server, 'close');
  try {
    await Promise.race([once(server.stdout, 'data'), closed.then(() => { throw new Error('Server exited early'); })]);
    const api = async (port, route, body, headers = {}) => {
      const res = await fetch('http://127.0.0.1:' + port + '/api/' + route, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie') };
    };
    assert.equal((await api(port, 'register', { user: 'aDmIn', pass: 'anything-valid' })).status, 409);
    assert.equal((await api(port, 'login', { user: 'Admin', pass: adminPass })).status, 401);
    assert.equal((await api(port, 'admin/login', { user: 'Admin', pass: adminPass })).status, 403);
    assert.equal((await api(adminPort, 'admin/players', undefined, { 'X-Forwarded-For': '198.51.100.1' })).status, 403);
    const save = { 'hs-account-v1': JSON.stringify({ name: '试玩账号', items: { fruit1: 1 }, mons: [] }) };
    const player = await api(port, 'register', { user: 'pilot', pass: 'previous-password', data: save });
    assert.equal(player.status, 200);
    const playerAuth = { Authorization: 'Bearer ' + player.data.token };
    const beforeReset = (await api(port, 'me', undefined, playerAuth)).data.save;
    assert.equal((await api(adminPort, 'admin/players', undefined, playerAuth)).status, 401);
    assert.equal((await api(adminPort, 'admin/reset', { user: 'pilot', pass: 'stolen-password' }, playerAuth)).status, 401);

    const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws');
    await once(ws, 'open');
    await new Promise(resolve => {
      ws.on('message', raw => { if (JSON.parse(raw).type === 'authed') resolve(); });
      ws.send(JSON.stringify({ type: 'auth', token: player.data.token }));
    });
    const wsClosed = once(ws, 'close');
    const admin = await api(adminPort, 'admin/login', { user: 'Admin', pass: adminPass });
    assert.equal(admin.status, 200);
    assert.match(admin.cookie, /HttpOnly; SameSite=Strict/);
    const auth = { Cookie: admin.cookie.split(';')[0] };
    assert.deepEqual((await api(adminPort, 'admin/players', undefined, auth)).data.players, ['pilot']);
    assert.equal((await api(port, 'me', undefined, auth)).status, 401);
    assert.equal((await api(adminPort, 'admin/reset', { user: 'pilot', pass: 'wrong-origin' }, { ...auth, Origin: 'https://external.example' })).status, 403);
    assert.equal((await api(adminPort, 'admin/reset', { user: 'pilot', pass: 'short' }, auth)).status, 400);
    assert.equal((await api(adminPort, 'admin/reset', { user: 'ghost', pass: 'valid-password' }, auth)).status, 404);
    assert.equal((await api(adminPort, 'admin/reset', { user: 'PILOT', pass: 'replacement-password' }, auth)).data.user, 'pilot');
    await wsClosed;
    assert.equal((await api(port, 'me', undefined, playerAuth)).status, 401);
    assert.equal((await api(port, 'login', { user: 'pilot', pass: 'previous-password' })).status, 401);
    const relogin = await api(port, 'login', { user: 'pilot', pass: 'replacement-password' });
    assert.equal(relogin.status, 200);
    assert.deepEqual(relogin.data.save, beforeReset);
    assert.equal((await api(adminPort, 'admin/logout', {}, auth)).status, 200);
    assert.equal((await api(adminPort, 'admin/players', undefined, auth)).status, 401);
    const audit = fs.readFileSync(path.join(data, 'admin-resets.log'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.deepEqual(audit.map(x => x.user), ['pilot']);
    assert(!JSON.stringify(audit).includes('replacement-password'));
    console.log('PASS separate admin bootstrap and login, restricted endpoints, password reset, session revocation and unchanged save');
  } finally {
    server.kill();
    await closed;
  }
}

run().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => fs.rmSync(data, { recursive: true, force: true }));
