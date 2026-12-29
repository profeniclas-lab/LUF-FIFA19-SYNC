/* FIFA 19 rating engine: position-weighted, deterministic reference-based adjustment. */
(function(root){
'use strict';
const groups={
0:{gkdiving:21,gkhandling:21,gkpositioning:21,gkreflexes:21,reactions:11,gkkicking:5},
5:{standingtackle:17,marking:14,interceptions:13,headingaccuracy:10,strength:10,slidingtackle:10,aggression:7,shortpassing:5,reactions:5,ballcontrol:4,jumping:3,sprintspeed:2},
3:{slidingtackle:14,interceptions:12,standingtackle:11,crossing:9,marking:8,stamina:8,reactions:8,sprintspeed:7,ballcontrol:7,shortpassing:7,acceleration:5,headingaccuracy:4},
2:{crossing:12,interceptions:12,slidingtackle:11,stamina:10,shortpassing:10,ballcontrol:8,standingtackle:8,reactions:8,marking:7,sprintspeed:6,acceleration:4,dribbling:4},
10:{shortpassing:14,interceptions:14,standingtackle:12,longpassing:10,ballcontrol:10,marking:9,reactions:7,stamina:6,aggression:5,slidingtackle:5,vision:4,strength:4},
14:{shortpassing:17,ballcontrol:14,vision:13,longpassing:13,reactions:8,dribbling:7,stamina:6,positioning:6,interceptions:5,standingtackle:5,longshots:4,finishing:2},
18:{shortpassing:16,ballcontrol:15,vision:14,dribbling:13,positioning:9,reactions:7,finishing:7,longshots:5,longpassing:4,acceleration:4,sprintspeed:3,agility:3},
12:{dribbling:15,ballcontrol:13,shortpassing:11,crossing:10,positioning:8,vision:7,reactions:7,acceleration:7,finishing:6,sprintspeed:6,stamina:5,longpassing:5},
23:{dribbling:16,ballcontrol:14,finishing:10,crossing:9,positioning:9,shortpassing:9,acceleration:7,reactions:7,sprintspeed:6,vision:6,longshots:4,agility:3},
21:{ballcontrol:15,dribbling:14,positioning:13,finishing:11,reactions:9,shortpassing:9,vision:8,acceleration:5,sprintspeed:5,shotpower:5,longshots:4,headingaccuracy:2},
25:{finishing:18,positioning:13,headingaccuracy:10,shotpower:10,ballcontrol:10,reactions:8,dribbling:7,strength:5,shortpassing:5,sprintspeed:5,acceleration:4,longshots:3,volleys:2}
};
const aliases={7:3,8:2,16:12,27:23};
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
function weights(pos){const w=groups[aliases[pos]??pos];if(!w)throw Error('Posicion FIFA no admitida: '+pos);return w;}
function raw(p,pos){let sum=0;for(const [k,w] of Object.entries(weights(pos))){const n=Number(p[k]);if(p[k]===''||p[k]==null||!Number.isInteger(n)||n<1||n>99)throw Error('Atributo invalido: '+k);sum+=n*w;}return sum;}
function rating(p,pos=Number(p.preferredposition1),modifier=Number(p.modifier)){if(!Number.isInteger(modifier)||modifier<-5||modifier>5)throw Error('Modifier fuera de rango');return clamp(Math.floor((raw(p,pos)+50)/100)+modifier,1,99);}
function evolve(reference,target,pos=Number(reference.preferredposition1)){
 if(!Number.isFinite(target)||target<1||target>99)throw Error('Overall objetivo invalido');
 target=Math.round(target);
 const originalPos=Number(reference.preferredposition1), originalRating=Number(reference.overallrating);
 if(!Number.isInteger(originalRating)||originalRating<1||originalRating>99)throw Error('Overall original invalido');
 const oldModifier=Number(reference.modifier);
 const calibrated=originalRating-Math.floor((raw(reference,originalPos)+50)/100);
 // Preserve a valid existing modifier when it already reproduces the stored rating.
 const m=Number.isInteger(oldModifier)&&oldModifier>=-5&&oldModifier<=5&&rating(reference,originalPos,oldModifier)===originalRating?oldModifier:clamp(calibrated,-5,5);
 const p={...reference,modifier:String(m),preferredposition1:String(pos)};
 const entries=Object.entries(weights(pos));
 if(entries.reduce((s,x)=>s+x[1],0)!==100)throw Error('Pesos invalidos');
 const before=rating(p,pos,m);
 if(target!==before){
 const dir=target>before?1:-1;
 // Uniform integer shift, then distribute remaining points with minimum distortion.
 let best=0;
 for(let d=1;d<=98;d++){const trial={...p};for(const [k] of entries)trial[k]=String(clamp(Number(reference[k])+dir*d,1,99));const r=rating(trial,pos,m);if(dir*(r-target)>0)break;best=d;if(r===target)break;}
 for(const [k] of entries)p[k]=String(clamp(Number(reference[k])+dir*best,1,99));
 let steps=0;
 while(rating(p,pos,m)!==target&&steps++<2000){
 const candidates=entries.filter(([k])=>Number(p[k])+dir>=1&&Number(p[k])+dir<=99).sort((a,b)=>Math.abs(Number(p[a[0]])-Number(reference[a[0]]))-Math.abs(Number(p[b[0]])-Number(reference[b[0]]))||b[1]-a[1]);
 if(!candidates.length)break;
 const k=candidates[0][0];p[k]=String(Number(p[k])+dir);
 }
 }
 if(rating(p,pos,m)!==target)throw Error('Objetivo no alcanzable con modifier fijo');
 p.overallrating=String(target);
 return {player:p,modifier:m,calibrationResidual:originalRating-rating(reference,originalPos,m),before,after:target,changes:entries.filter(([k])=>String(reference[k])!==p[k]).map(([k])=>({attribute:k,old:Number(reference[k]),new:Number(p[k])}))};
}
root.Fifa19Rating={weights,raw,rating,evolve};
})(typeof module!=='undefined'?module.exports:globalThis);

