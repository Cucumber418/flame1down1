/* 服务器核验赠送和领取，客户端只重放已经结算的精元库存。 */
var NURSERY_GIFTS = (function () {
  'use strict';
  var LIMIT = 120, PAGE = 20;
  TX.add('nurseryGift', function (acc, args, env) {
    var r = env.fetch && env.fetch('nurseryGift', args);
    if (!r || !r.ok) return { ok:false, err:r && r.err || '请登录账号后使用精元赠送。' };
    if (!acc.items) acc.items = {};
    Object.keys(r.stock).forEach(function (k) { acc.items[k] = r.stock[k]; });
    return r;
  });
  return { LIMIT:LIMIT, PAGE:PAGE };
})();
