'use strict';

const fs = require('node:fs');
const path = require('node:path');
const A = require('./accounts');
const T = require('./tx');
const FILE = path.join(A.DATA_DIR, 'ladder.json');
const INITIAL = 1000, RANGE = 150, QUEUE_MS = 60_000, POOL = 9, BAN = 2;
const tiers = [[2200, '王者'], [1900, '宗师'], [1650, '钻石'], [1450, '铂金'], [1250, '黄金'], [1050, '白银'], [0, '青铜']];

function load() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
  catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { players:{}, matches:{} };
  }
}

function player(table, user) {
  return Object.hasOwn(table.players, user) ? table.players[user] : { score:INITIAL, wins:0, losses:0, draws:0, tokens:0 };
}

function view(user, table = load()) {
  const { score, wins, losses, draws } = player(table, user);
  return { score, wins, losses, draws, tier:tiers.find(([min]) => score >= min)[1] };
}

function settle(id, users, winner, quitter, played = true, now = Date.now()) {
  const table = load();
  if (Object.hasOwn(table.matches, id)) return table.matches[id].rows;
  const scores = users.map(user => player(table, user).score);
  const expected = 1 / (1 + 10 ** ((scores[1] - scores[0]) / 400));
  const change = Math.round(32 * ((winner === -1 ? .5 : winner === 0 ? 1 : 0) - expected));
  const rows = users.map((user, side) => {
    const record = player(table, user), previous = record.score;
    const result = winner === -1 ? 'draw' : winner === side ? 'win' : 'lose';
    const tokens = !played || quitter === side ? 0 : result === 'win' ? 20 : 10;
    record.score = Math.max(0, previous + (side === 0 ? change : -change));
    record[result === 'win' ? 'wins' : result === 'lose' ? 'losses' : 'draws']++;
    record.tokens += tokens;
    Object.defineProperty(table.players, user, { value:record, writable:true, configurable:true, enumerable:true });
    return { ...view(user, table), change:record.score - previous, result, tokens };
  });
  for (const [key, match] of Object.entries(table.matches)) if (now - match.at > 7 * 86400_000) delete table.matches[key];
  table.matches[id] = { at:now, rows };
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(table));
  fs.renameSync(FILE + '.tmp', FILE);
  return rows;
}

T.hook('ladderTokens', user => player(load(), user.name).tokens);
A.use((req, res, url) => {
  if (url !== '/api/ladder' || req.method !== 'GET') return false;
  const who = A.whoIs(req), account = who && A.loadUser(who.user);
  if (!account) { A.reply(res, 401, { error:'请登录后查看天梯赛。' }); return true; }
  const table = load(), row = player(table, account.name);
  const acc = JSON.parse(account.save?.data?.['hs-account-v1'] || 'null');
  const board = Object.entries(table.players).sort((a, b) => b[1].score - a[1].score || b[1].wins - a[1].wins || a[0].localeCompare(b[0]));
  const hideCrew = new URL(req.url, 'http://localhost').searchParams.get('hideCrew') === '1';
  const top = board.map(([user], i) => ({ user, position:i+1, crew:A.isCrewName(user) }))
    .filter(entry => !hideCrew || !entry.crew).slice(0, 20)
    .map(entry => ({ ...entry, name:require('./social').gameName(entry.user), ...view(entry.user, table) }));
  A.reply(res, 200, { ok:true, ...view(account.name, table), pool:POOL, ban:BAN, range:RANGE, position:board.findIndex(([user]) => user === account.name) + 1,
    pending:Math.max(0, row.tokens - (acc?.ladderPaid || 0)), top });
  return true;
});

module.exports = { load, view, settle, RANGE, QUEUE_MS, POOL, BAN };
