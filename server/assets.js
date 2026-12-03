/* 按文件内容标记静态资源，发布时修改时间变化不会使未改动素材失效。 */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto'), A = require('./accounts');
var ROOT = path.resolve(__dirname, '..'), hashes = Object.create(null), manifest = null, checked = 0;
var EXT = /\.(?:js|css|png|jpe?g|webp|gif|svg|ico|mp3|ogg|m4a|woff2?|ttf)$/i;
function digest(file, stat) {
  var st = stat || fs.statSync(file), stamp = st.size + ':' + st.mtimeMs + ':' + st.ctimeMs, old = hashes[file];
  if (!old || old.stamp !== stamp) hashes[file] = { stamp: stamp, hash: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 20) };
  return hashes[file].hash;
}
function read(force) {
  if (!force && manifest && Date.now() - checked < 1000) return manifest;
  var files = {};
  function walk(dir) { if (!fs.existsSync(dir)) return; fs.readdirSync(dir).sort().forEach(function (name) { var file = path.join(dir, name), st = fs.statSync(file); if (st.isDirectory()) walk(file); else if (EXT.test(name)) files['/' + path.relative(ROOT, file).split(path.sep).join('/')] = digest(file, st); }); }
  ['js','css','images','audio','fonts'].forEach(function (dir) { walk(path.join(ROOT, dir)); });
  manifest = { version: crypto.createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0,20), files: files }; checked = Date.now(); return manifest;
}
A.use(function (req, res, url) { if (url !== '/api/assets' || req.method !== 'GET') return false; A.reply(res, 200, read()); return true; });
module.exports = { digest: digest, read: read };
