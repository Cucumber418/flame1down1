'use strict';

var crypto = require('crypto');
var fs = require('fs');
var path = require('path');
var dataDir = process.env.DATA_DIR || path.resolve(__dirname, '..', '..', 'flame1down-data');
var keyFile = path.join(dataDir, 'admin-bootstrap-key.pem');
var accountFile = path.join(dataDir, 'admin-account.json');

function bootstrap(envelope) {
  if (fs.existsSync(accountFile)) { console.log('管理员账号已创建'); return; }
  if (!envelope) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    if (!fs.existsSync(keyFile)) {
      var pair = crypto.generateKeyPairSync('rsa', { modulusLength: 3072, privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
        publicKeyEncoding: { type: 'spki', format: 'pem' } });
      fs.writeFileSync(keyFile, pair.privateKey, { mode: 0o600, flag: 'wx' });
    }
    var publicKey = crypto.createPublicKey(fs.readFileSync(keyFile)).export({ type: 'spki', format: 'der' });
    console.log('FLAME_ADMIN_BOOTSTRAP_PUBLIC_KEY=' + publicKey.toString('base64'));
    return;
  }
  if (!/^[A-Za-z0-9+/]{512}$/.test(envelope)) throw new Error('管理员初始化载荷格式不对');
  var decrypted = crypto.privateDecrypt({ key: fs.readFileSync(keyFile), oaepHash: 'sha256' }, Buffer.from(envelope, 'base64'));
  var record = JSON.parse(decrypted);
  if (!/^[a-f0-9]{32}$/.test(record.salt) || !/^[a-f0-9]{128}$/.test(record.hash)) throw new Error('管理员凭证格式不对');
  var temp = accountFile + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify({ salt: record.salt, hash: record.hash }), { mode: 0o600, flag: 'wx' });
  try { fs.linkSync(temp, accountFile); } finally { fs.unlinkSync(temp); }
  fs.unlinkSync(keyFile);
  console.log('管理员账号 Admin 已创建');
}

try { bootstrap(fs.readFileSync(0, 'utf8').trim()); }
catch (err) {
  console.error('管理员账号初始化失败：' + (err.code || err.name));
  process.exitCode = 1;
}
