'use strict';

var fs = require('fs');
var PAGE_SIZE = 20, BLOCK_SIZE = 65536;

// 新记录与结算一起保存在账号文件中，普通云存档上传无法覆盖它。
function record(u, now, args, result, change) {
  if (!Array.isArray(u.summonHistory)) u.summonHistory = [];
  u.summonHistory.push({ at: now, pool: String(args.pool), n: args.n, free: !!result.free, cost: result.cost,
    tokens: (change.items && change.items.sumTok) || 0, draws: result.list });
}

// 旧账本只有整批结算，按实发数量还原可显示的信息。
function oldDraw(raw, user, pool) {
  if (raw.indexOf('"op":"summon"') < 0) return null;
  var x;
  try { x = JSON.parse(raw.toString('utf8')); } catch (e) { return null; }
  if (!x || x.op !== 'summon' || x.u !== user || x.summonRecorded || !x.args || !x.d) return null;
  var p = String(x.args.pool), n = x.args.n, at = Date.parse(x.t);
  if ((p !== 'saint' && p !== 'friend') || (pool && p !== pool) || (n !== 1 && n !== 10) || !isFinite(at)) return null;
  var wallet = x.d.items || {}, items = {};
  Object.keys(wallet).forEach(function (k) {
    if (k !== 'sumTok' && /^[a-zA-Z0-9_]+$/.test(k) && typeof wallet[k] === 'number' && wallet[k] > 0) items[k] = wallet[k];
  });
  return { at: at, pool: p, n: n, free: !!x.args.free, cost: Math.max(0, -(wallet[p === 'saint' ? 'g_core' : 'fPt'] || 0)),
    tokens: Math.max(0, wallet.sumTok || 0), totals: { exp: Math.max(0, x.d.exp || 0), energy: Math.max(0, x.d.energy || 0), items: items } };
}

// 从页游标向前逐块扫描 JSONL，保留跨块的行。历史久的账号只需读取当前页之前的范围。
async function readOlder(file, user, pool, before, limit) {
  var handle;
  try { handle = await fs.promises.open(file, 'r'); }
  catch (err) { if (err.code === 'ENOENT') return []; throw err; }
  var rows = [];
  function readLine(bytes, end) {
    var result = oldDraw(bytes, user, pool);
    if (result) rows.push({ row: result, cursor: 'l:' + end });
  }
  try {
    var size = (await handle.stat()).size, pos = before == null ? size : Math.min(size, before), carry = Buffer.alloc(0);
    while (pos > 0 && rows.length < limit) {
      var start = Math.max(0, pos - BLOCK_SIZE), block = Buffer.alloc(pos - start);
      var read = await handle.read(block, 0, block.length, start);
      if (read.bytesRead !== block.length) throw new Error('Ledger changed during read');
      var data = carry.length ? Buffer.concat([block, carry]) : block, end = data.length;
      for (var i = data.lastIndexOf(10); i >= 0; i = i ? data.lastIndexOf(10, i - 1) : -1) {
        readLine(data.subarray(i + 1, end), start + end);
        if (rows.length >= limit) return rows;
        end = i;
      }
      carry = data.subarray(0, end);
      pos = start;
    }
    if (!pos && carry.length && rows.length < limit) readLine(carry, carry.length);
    return rows;
  } finally { await handle.close(); }
}

async function page(file, u, pool, cursor) {
  var at = cursor && /^([ml]):(\d{1,15})$/.exec(cursor);
  if ((cursor && !at) || (pool && pool !== 'saint' && pool !== 'friend')) return null;
  var rows = [], list = Array.isArray(u.summonHistory) ? u.summonHistory : [];
  if (!at || at[1] === 'm') {
    var i = at ? Math.min(+at[2], list.length) : list.length;
    while (i > 0 && rows.length <= PAGE_SIZE) {
      var row = list[--i];
      if (row && (!pool || row.pool === pool)) rows.push({ row: row, cursor: 'm:' + (i + 1) });
    }
  }
  if (rows.length <= PAGE_SIZE) {
    rows = rows.concat(await readOlder(file, u.name, pool, at && at[1] === 'l' ? +at[2] : null, PAGE_SIZE + 1 - rows.length));
  }
  return { rows: rows.slice(0, PAGE_SIZE).map(function (x) { return x.row; }), next: rows[PAGE_SIZE] ? rows[PAGE_SIZE].cursor : null };
}

module.exports = { record: record, page: page };
