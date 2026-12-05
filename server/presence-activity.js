/* 在线活动采用固定类型；客户端不能写任意播报文字或改变对战忙碌状态。 */
'use strict';
var SIMPLE = { hotpot:'煮火锅',snow:'堆雪人',snowPanel:'查看堆雪人活动',highland:'查看高地之王活动',knight:'讨伐鲁普雷希特骑士',wiki:'查阅Wiki',story:'阅读剧情',home:'布置基地',farm:'照料种植园',summon:'召唤精灵',nursery:'孵化精灵',forge:'冶炼道具',spa:'温泉疗养',tower:'挑战先驱之塔',away:'暂离' };
var PAGES = { bag:'整理精灵背包',store:'查看精灵仓库',dex:'查阅黄冈秘鉴',items:'整理储存箱',social:'查看好友',log:'阅读航行日志',christmas:'参加圣诞活动',holo:'查看飞船终端',explore:'探索星球' };
var ARENA = { rank:'参加竞技排位',sandbox:'进行沙盒训练',brawl:'匹配精灵大乱斗',contest:'查看争霸赛',home:'选择作战模式' };
function label(a) {
  if (!a || typeof a !== 'object') return null;
  if (Object.prototype.hasOwnProperty.call(SIMPLE,a.kind)) return SIMPLE[a.kind];
  if (a.kind === 'page') return Object.prototype.hasOwnProperty.call(PAGES,a.id) ? PAGES[a.id] : null;
  if (a.kind === 'arena') return Object.prototype.hasOwnProperty.call(ARENA,a.id) ? ARENA[a.id] : null;
  var E = require('./tx').engine();
  if (a.kind === 'field' && typeof a.id === 'string') { var R = E.PVE.regionById(a.id); return R ? '探索' + R.name : null; }
  if (a.kind === 'boss' && typeof a.id === 'string' && Object.prototype.hasOwnProperty.call(E.PVE.BOSSES,a.id)) return '挑战' + E.PVE.BOSSES[a.id].name;
  return null;
}
module.exports = { label:label,age:90000 };
