'use strict';

var fs = require('fs');
var os = require('os');
var path = require('path');
var crypto = require('crypto');
var execFile = require('util').promisify(require('child_process').execFile);
var A = require('./accounts');
var BACKUPS = process.env.BACKUP_DIR || '/opt/flame1down-backups';
var ARCHIVE = /^saves-\d{8}-\d{6}-[\w-]+\.tar\.gz$/;
var CHECKPOINT = /^before-[a-f0-9]{32}$/;
var TTL = 5 * 60e3;
var previews = new Map();

function read(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

function candidates(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter(function (f) { return f.isFile(); }); }
  catch (err) { if (err.code === 'ENOENT') return []; throw err; }
}

function scope(kind, user) {
  if (kind !== 'one' && kind !== 'all') return [];
  return A.listUsers().filter(function (u) {
    return (kind === 'all' || u.name === user) && u.name.toLowerCase() !== 'admin';
  });
}

function stats(save) {
  var a;
  try { a = JSON.parse((save && save.data && save.data['hs-account-v1']) || 'null'); } catch (err) { return null; }
  if (!a || !Array.isArray(a.mons)) return null;
  return { savedAt: save.savedAt || null, mons: a.mons.length, chapters: Object.keys(a.story || {}).filter(function (k) { return a.story[k] && a.story[k].done; }).length };
}

function sources(kind, user) {
  var list = candidates(BACKUPS).filter(function (entry) { return ARCHIVE.test(entry.name); }).map(function (entry) {
    var st = fs.lstatSync(path.join(BACKUPS, entry.name));
    return { id: entry.name, at: st.mtimeMs, kind: 'archive' };
  });
  candidates(A.SAVE_POINTS).forEach(function (entry) {
    var id = entry.name.slice(0, -5);
    if (!entry.name.endsWith('.json') || !CHECKPOINT.test(id)) return;
    var st = fs.lstatSync(path.join(A.SAVE_POINTS, entry.name));
    list.push({ id: id, at: st.mtimeMs, kind: 'checkpoint' });
  });
  if (kind === 'one' && scope(kind, user).length) {
    var prev = A.previousSave(user), summary = prev && stats(prev.save);
    if (summary) list.push({ id: 'previous', at: summary.savedAt, kind: 'previous' });
  }
  return list.sort(function (a, b) { return b.at - a.at; });
}

async function archiveRows(source) {
  var archive = path.join(BACKUPS, source), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flame-save-'));
  try {
    if (!fs.lstatSync(archive).isFile()) throw new Error('不是有效备份');
    await execFile('tar', ['-xzf', archive, '-C', dir, '--no-same-owner', '--no-same-permissions', '--wildcards', '--', '*/users/*.json'],
      { timeout: 30000, maxBuffer: 1024 * 1024 });
    var rows = [];
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (root) {
      if (!root.isDirectory()) return;
      var users = path.join(dir, root.name, 'users');
      if (!fs.existsSync(users) || !fs.lstatSync(users).isDirectory()) return;
      candidates(users).forEach(function (entry) {
        if (!/^[a-f0-9]+\.json$/.test(entry.name)) return;
        var row = read(path.join(users, entry.name));
        if (row && typeof row.name === 'string' && Buffer.from(row.name.toLowerCase()).toString('hex') + '.json' === entry.name && stats(row.save)) rows.push(row);
      });
    });
    return rows;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function cleanup() {
  var now = Date.now();
  previews.forEach(function (plan, token) { if (plan.expires < now) previews.delete(token); });
}

async function preview(session, body) {
  cleanup();
  var source = body.source, targets = scope(body.scope, body.user);
  if (typeof source !== 'string' || !targets.length) return { error: '请选择备份和回档范围' };
  var rows;
  if (source === 'previous' && body.scope === 'one') {
    rows = [A.previousSave(body.user)].filter(function (row) { return row && stats(row.save); });
  } else if (CHECKPOINT.test(source)) {
    var file = path.join(A.SAVE_POINTS, source + '.json');
    if (!fs.lstatSync(file).isFile()) return { error: '备份无效' };
    rows = read(file).users;
  } else if (ARCHIVE.test(source)) rows = await archiveRows(source);
  else return { error: '请选择现存的备份' };

  var byName = new Map(rows.map(function (row) { return [row.name, row]; })), matched = [], missing = [];
  targets.forEach(function (target) {
    var row = byName.get(target.name);
    if (row && row.created === target.created && (stats(row.save) || CHECKPOINT.test(source) && (!row.save || !Object.keys(row.save.data || {}).length))) {
      matched.push({ name: row.name, created: row.created, save: row.save });
    } else missing.push(target.name);
  });
  if (!matched.length) return { error: '这份备份没有可回档的玩家存档' };
  var token = crypto.randomBytes(16).toString('hex');
  previews.forEach(function (plan, k) { if (plan.session === session && !plan.result) previews.delete(k); });
  previews.set(token, { session: session, expires: Date.now() + TTL, source: source, rows: matched });
  return { token: token, count: matched.length, missing: missing, users: matched.map(function (r) {
    return Object.assign({ name: r.name }, stats(r.save));
  }) };
}

function commit(session, token, disconnect) {
  cleanup();
  var plan = typeof token === 'string' && previews.get(token);
  if (!plan || plan.session !== session) return { error: '预览已过期，请重新选择备份并预览' };
  if (plan.result) return plan.result;
  var names = plan.rows.map(function (r) { return r.name; });
  var checkpoint = A.restoreSaves(plan.rows, plan.source);
  plan.result = { count: names.length, checkpoint: checkpoint };
  plan.rows = null;
  require('./pve').clearUsers(names);
  names.forEach(function (name) { disconnect(name, true); });
  return plan.result;
}

module.exports = { sources: sources, preview: preview, commit: commit };
