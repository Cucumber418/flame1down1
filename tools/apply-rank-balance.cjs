'use strict';
const fs=require('fs'),path=require('path'),dir=path.resolve(__dirname,'../reports/rank-balance-20261129'),fit=JSON.parse(fs.readFileSync(path.join(dir,'fit.json'))),search=JSON.parse(fs.readFileSync(path.join(dir,'loadouts.json')));
if(fit.games!==1000||Object.keys(fit.strength).length!==30)throw Error('Expected 1000 games and all 30 S2 species');
const data={date:'2026-11-29',seed:fit.seed,games:fit.games,level:100,method:'完整S2名单，优化配招、战术AI、500组交换双方位置的5v5对局；岭逻辑回归拟合整队胜负贡献。',strength:fit.strength,loadouts:search.primary};
fs.writeFileSync(path.join(__dirname,'../js/data/rank-balance.js'),'/* 由 tools/apply-rank-balance.cjs 生成；实战与不确定性见 reports/rank-balance-20261129。 */\nvar RANK_BALANCE = '+JSON.stringify(data,null,2)+';\n');
console.log('Updated S2 strength table and verified loadouts for 30 species');
