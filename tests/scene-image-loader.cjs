'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const requests = [];
class Image {
  set src(src) {
    this.src_ = src;
    requests.push(this);
  }
  decode() {
    return new Promise(resolve => { this.finish = resolve; });
  }
}

let version = 'a';
const assets = { url: src => src + '?asset=' + version };
const ctx = vm.createContext({ Image, URL, setTimeout, clearTimeout, window: { HSASSETS: assets }, HSASSETS: assets,
  document: { baseURI: 'https://game.example/' } });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/ui/loader.js'), 'utf8'), ctx);

(async () => {
  const progress = [];
  let entered = false;
  const files = ['/images/terrain.webp', '/images/rare.webp'];
  const loaded = ctx.LOADER.decodeImages([files[0], ...files], (n, total) => progress.push([n, total]))
    .then(() => { entered = true; });
  assert.equal(requests.length, 2);
  requests[0].onload();
  requests[1].onload();
  requests[0].finish();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(progress, [[1, 2]]);
  assert.equal(entered, false);
  requests[1].finish();
  await loaded;
  assert.deepEqual(progress, [[1, 2], [2, 2]]);
  await ctx.LOADER.decodeImages(files);
  assert.equal(requests.length, 2);

  const missing = '/images/npc.png';
  const rejected = ctx.LOADER.decodeImages([missing]);
  requests.at(-1).onerror();
  await assert.rejects(rejected, /图片未加载完成/);
  const retried = ctx.LOADER.decodeImages([missing]);
  requests.at(-1).onload();
  requests.at(-1).finish();
  await retried;
  assert.equal(requests.length, 4);

  version = 'b';
  const updated = ctx.LOADER.decodeImages([files[0]]);
  requests.at(-1).onload();
  requests.at(-1).finish();
  await updated;
  assert.equal(requests.length, 5);
  console.log('PASS scene images wait for every decode, reuse versioned assets, and retry failed images');
})().catch(err => { console.error(err); process.exitCode = 1; });
