'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const args=process.argv.slice(2),option=(k,d)=>{const i=args.indexOf('--'+k);return i<0?d:args[i+1];};
const dir=path.resolve(option('dir','reports/rank-balance-20261205')),date=option('date','2026-12-05');
const taskData=fs.mkdtempSync(path.join(os.tmpdir(),'flame-rank-apply-'));process.env.DATA_DIR=taskData;process.on('exit',()=>fs.rmSync(taskData,{recursive:true,force:true}));
const E=require('../server/tx').engine(),ids=Array.from(E.RANK_ROSTER,s=>s.id),fit=JSON.parse(fs.readFileSync(path.join(dir,'fit.json'))),search=JSON.parse(fs.readFileSync(path.join(dir,'loadouts.json')));
if(fit.games<1000||fit.pairs*2!==fit.games||JSON.stringify(Object.keys(fit.strength).sort())!==JSON.stringify(ids.slice().sort()))throw Error('Expected at least 1000 paired games and the complete current S2 roster');
for(const id of ids){const moves=search.primary[id],s=E.SPMAP[id];if(!Number.isFinite(fit.strength[id])||!moves||moves.length!==4||new Set(moves).size!==4||!moves.every(n=>E.M[n]&&s.moves.concat(s.hidden).includes(n)))throw Error('Invalid strength/loadout: '+id);}
const validation=JSON.parse(fs.readFileSync(path.join(dir,'validation.json')));
if(validation.count<1000||validation.games.length!==validation.count||validation.seed===fit.seed)throw Error('Expected independent validation games');
const report=path.relative(path.resolve(__dirname,'..'),dir).split(path.sep).join('/');
const data={date,report,seed:fit.seed,games:fit.games,level:100,method:`完整S2名单（${ids.length}只），${search.rounds}轮配招筛选、战术AI、${fit.pairs}组交换双方位置的5v5对局；岭逻辑回归拟合整队胜负贡献，另以${validation.count}局正式匹配验证。`,strength:fit.strength,loadouts:search.primary};
fs.writeFileSync(path.join(__dirname,'../js/data/rank-balance.js'),'/* 由 tools/apply-rank-balance.cjs 生成；实战与不确定性见 '+report+'。 */\nvar RANK_BALANCE = '+JSON.stringify(data,null,2)+';\n');
console.log(`Updated S2 strength table and legal searched loadouts for all ${ids.length} species`);
