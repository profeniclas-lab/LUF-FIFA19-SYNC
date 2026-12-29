'use strict';
const assert=require('node:assert/strict');
const {Fifa19Rating:e}=require('./rating-engine.js');
const positions=[0,2,3,5,7,8,10,12,14,16,18,21,23,25,27];
const keys=[...new Set(positions.flatMap(p=>Object.keys(e.weights(p))))];
let count=0;
for(const pos of positions){
 assert.equal(Object.values(e.weights(pos)).reduce((a,b)=>a+b,0),100);
 for(const base of [20,50,75,90]){
 const p=Object.fromEntries(keys.map((k,i)=>[k,String(base+(i%5)-2)]));
 p.preferredposition1=String(pos);p.modifier='0';p.overallrating=String(e.rating(p));
 for(const target of [10,40,65,85,98]){
 const result=e.evolve(p,target,pos);
 assert.equal(e.rating(result.player),target);
 assert.equal(result.player.overallrating,String(target));
 assert.equal(p.modifier,'0');
 count++;
 }
 }
}
console.log('Synthetic rating cases passed:',count);

