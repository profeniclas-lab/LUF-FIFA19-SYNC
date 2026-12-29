/* Local, deterministic FIFA 19 TSV sync. No network or file-system access. */
(function(root){
'use strict';
const R=typeof module!=='undefined'?require('./rating-engine.js').Fifa19Rating:root.Fifa19Rating;
const SC=typeof module!=='undefined'?require('./schema.js').SyncSchema:root.SyncSchema;
const FREE='111592', LIMIT=33, POS={POR:0,LD:3,DFC:5,LI:7,MD:12,MC:14,MI:16,MCO:18,DC:25};
const PK=Array.from({length:4},(_,i)=>'preferredposition'+(i+1));
const ATTR=[...new Set([0,2,3,5,7,8,10,12,14,16,18,21,23,25,27].flatMap(p=>Object.keys(R.weights(p))))];
const ALLOWED=new Set([...Object.values(POS),2,8,10,21,23,27]);
const cmp=(a,b)=>Number(a)-Number(b);
function parse(text,name,external=false){
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);
 while(lines.at(-1)==='')lines.pop();
 if(lines.length<2)throw Error(name+': archivo vacío');
 const header=lines[0].split('\t'), cols=header.map(x=>x.trim().toLowerCase());
 if(new Set(cols).size!==cols.length||cols.some(x=>!x))throw Error(name+': encabezados inválidos');
 const rows=lines.slice(1).map((line,i)=>{
  const cells=line.split('\t');
  if(cells.length!==cols.length)throw Error(name+': línea '+(i+2)+', '+cells.length+' columnas; se esperaban '+cols.length);
  return Object.fromEntries(cols.map((k,j)=>[k,external?cells[j].trim():cells[j]]));
 });
 return {name,header,cols,rows};
}
function serialize(t){return t.header.join('\t')+'\r\n'+t.rows.map(r=>t.cols.map(k=>r[k]).join('\t')).join('\r\n')+'\r\n';}
function decode(buf){
 const b=new Uint8Array(buf);
 if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le',{fatal:true}).decode(b.subarray(2));
 if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be',{fatal:true}).decode(b.subarray(2));
 return new TextDecoder('utf-8',{fatal:true}).decode(b).replace(/^\uFEFF/,'');
}
function encode(s){const b=new Uint8Array(2+2*s.length);b[0]=255;b[1]=254;for(let i=0;i<s.length;i++){const n=s.charCodeAt(i);b[2+i*2]=n&255;b[3+i*2]=n>>8;}return b;}
function need(t,keys){for(const k of keys)if(!t.cols.includes(k))throw Error(t.name+': falta '+k);}
function id(v){if(!/^\d+$/.test(v??'')||!Number.isSafeInteger(+v)||+v<1)throw Error('ID inválido: '+v);return String(+v);}
function index(rows,key,skipZero=false){const m=new Map();for(const r of rows){if(skipZero&&r[key]==='0')continue;const k=id(r[key]);if(m.has(k))throw Error('ID duplicado '+key+': '+k);m.set(k,r);}return m;}
function positions(reference,entry){
 const old=PK.map(k=>Number(reference[k])).filter(p=>ALLOWED.has(p));
 const a=String(entry.position1??'').toUpperCase(),b=String(entry.position2??'').toUpperCase();
 if(!a||!Object.hasOwn(POS,a)||b&&!Object.hasOwn(POS,b))throw Error('Posiciones LUF inválidas: '+a+'/'+b);
 const primary=POS[a], secondary=b?POS[b]:-1;
 const out=[primary,secondary===primary?-1:secondary];
 if(out[1]===-1&&old[1]!==undefined&&!out.includes(old[1])&&old[1]!==old[0])out[1]=old[1];
 for(const v of old)if(!out.includes(v)&&out.length<4)out.push(v);
 while(out.length<4)out.push(-1);
 return out;
}
function g(p){return p===0?0:p<=8?1:p<=19?2:3}
function canonical(p){return ({4:5,6:5,9:10,11:10,13:14,15:14,17:18,19:18,20:21,22:21,24:25,26:25})[p]??p}
function value(p,k){return Number(p[k])||0;}
function compareQuality(a,b,pm){return value(pm.get(b.playerid),'overallrating')-value(pm.get(a.playerid),'overallrating')||cmp(a.playerid,b.playerid)}
function goalie(r,pm){return pm.get(r.playerid).preferredposition1==='0';}
function score(slot,r,pm,oldTeam){
 const p=pm.get(r.playerid), pp=PK.map(k=>+p[k]).filter(v=>v>=0);
 if((slot===0)!==(pp[0]===0))return -100000;
 let best=0;
 for(let i=0;i<pp.length;i++){
 const x=pp[i];best=Math.max(best,(x===canonical(slot)?100:g(x)===g(slot)?42:0)-i*10);
 }
 return best+value(p,'overallrating')*1.4+(oldTeam.get(r.playerid)===r.teamid&&+r.position===slot?18:0);
}
// Rectangular Hungarian assignment, 11 formation slots x full squad.
function assign(slots,rows,pm,oldTeam){
 const n=slots.length,m=rows.length,u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
 for(let i=1;i<=n;i++){
  p[0]=i;let j0=0;const min=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
  do{used[j0]=true;let i0=p[j0],delta=Infinity,j1=0;
   for(let j=1;j<=m;j++)if(!used[j]){const cur=-score(slots[i0-1],rows[j-1],pm,oldTeam)-u[i0]-v[j];if(cur<min[j]){min[j]=cur;way[j]=j0}if(min[j]<delta){delta=min[j];j1=j}}
   for(let j=0;j<=m;j++)if(used[j]){u[p[j]]+=delta;v[j]-=delta}else min[j]-=delta;
   j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0);
 }
 const result=Array(n);for(let j=1;j<=m;j++)if(p[j])result[p[j]-1]=rows[j-1];
 return result;
}
function tsv(rows,keys){return keys.join('\t')+'\n'+rows.map(r=>keys.map(k=>String(r[k]??'').replace(/[\t\r\n]/g,' ')).join('\t')).join('\n')+'\n'}
function validateSchema(table,key){
 const schema=SC[key];
 if(table.cols.length!==schema.columns.length||schema.columns.some(k=>!table.cols.includes(k)))throw Error(table.name+': estructura de columnas distinta a la base homologada.');
 const fields=Object.entries(schema.ranges);
 let n=0;
 for(const row of table.rows){n++;for(const [k,[lo,hi]] of fields){const x=row[k];if(!/^-?\d+$/.test(x)||+x<lo||+x>hi)throw Error(table.name+': fila '+(n+1)+', '+k+' = '+x+' fuera de '+lo+'…'+hi);}}
}
function sync(input,options={}){
 const p=parse(input.players,'players'), l=parse(input.links,'teamplayerlinks'), t=parse(input.teams,'teams'), u=parse(input.luf,'LUF jugadores',true),c=parse(input.clubs,'LUF clubes',true);
 validateSchema(p,'players');validateSchema(l,'teamplayerlinks');validateSchema(t,'teams');
 need(p,['playerid','overallrating','modifier',...PK,...ATTR]);need(l,['playerid','teamid','position','jerseynumber','artificialkey']);need(t,['teamid','teamname','overallrating','matchdayoverallrating']);need(u,['playerid','teamid']);
 const clubKey=c.cols.includes('teamid')?'teamid':'id_club_fifa';need(c,[clubKey]);
 if(p.rows.length!==26000||l.rows.length!==27000||t.rows.length!==814)throw Error('La capacidad de la base no coincide con la versión homologada (26.000 / 27.000 / 814 filas).');
 const pm=index(p.rows,'playerid',true),tm=index(t.rows.filter(r=>r.teamname!==''),'teamid',true);
 if(!tm.has(FREE))throw Error('Falta equipo de agentes libres');
 const cm=index(c.rows,clubKey),clubs=new Set(cm.keys());
 if(clubs.has(FREE))throw Error('La tabla de clubes no debe incluir agentes libres');
 for(const k of clubs)if(!tm.has(k))throw Error('Club LUF inexistente en FIFA: '+k);
 const reference=parse(input.reference||input.players,'referencia FIFA');need(reference,['playerid','overallrating','modifier',...PK,...ATTR]);
 validateSchema(reference,'players');
 if(reference.rows.length!==p.rows.length||reference.cols.join()!==p.cols.join())throw Error('Referencia y base actual incompatibles');
 const rm=index(reference.rows,'playerid',true);
 if(rm.size!==pm.size||[...pm.keys()].some(k=>!rm.has(k)))throw Error('La referencia tiene jugadores distintos a la base actual');
 const oldTeam=new Map(),linkBy=new Map(),oldRoster=new Map(),keySet=new Set(),pairSet=new Set();
 const scope=k=>clubs.has(k)||k===FREE;
 for(const r of l.rows){
  const key=r.artificialkey,pair=r.teamid+':'+r.playerid;
  if(keySet.has(key))throw Error('artificialkey duplicado: '+key);keySet.add(key);
  if(pairSet.has(pair)&&r.playerid!=='0')throw Error('Vínculo duplicado: '+pair);pairSet.add(pair);
  if(r.playerid==='0'||!scope(r.teamid))continue;
  if(!pm.has(r.playerid))throw Error('Vínculo sin jugador: '+pair);
  if(!linkBy.has(r.playerid))linkBy.set(r.playerid,[]);linkBy.get(r.playerid).push(r);
  if(!oldRoster.has(r.teamid))oldRoster.set(r.teamid,[]);oldRoster.get(r.teamid).push({...r});
 }
 const issues=[],warnings=[],audit=[],teamAudit=[],affected=new Set(),seen=new Set();
 const stats={jugadores:u.rows.length,clubes:clubs.size,transferencias:0,libres:0,overalls:0,posiciones:0,atributos:0,calibrados:0,residual:0,excedentes:0,clubesExcedidos:0,clubesActualizados:0};
 const hasRating=u.cols.includes('overallrating'),hasPositions=u.cols.includes('position1');
 if(!hasRating)warnings.push('Exportación antigua: sin overall, se conservan atributos.');
 if(!hasPositions)warnings.push('Exportación antigua: sin posiciones, se conservan posiciones.');
 if(!input.reference)warnings.push('Sin referencia separada: se utilizó la base actual.');
 for(const e of u.rows){
  let k,d;
  try{
   k=id(e.playerid);d=id(e.teamid);
   if(seen.has(k))throw Error('Jugador duplicado');seen.add(k);
   if(!scope(d))throw Error('Destino no incluido en LUF: '+d);
   const p=pm.get(k),ref=rm.get(k),links=linkBy.get(k)||[];
   if(!p||!ref||links.length!==1)throw Error('Jugador ausente o vínculo ambiguo ('+links.length+')');
   const r=links[0],src=r.teamid;oldTeam.set(k,src);
   let changes=[],old=Number(p.overallrating), oldPos=PK.map(x=>p[x]).join('/'), newPos=PK.map(x=>p[x]);
   if(options.positions!==false&&hasPositions)newPos=positions(ref,e).map(String);
   let target=old;
   if(options.ratings!==false&&hasRating){if(e.overallrating===''||!Number.isFinite(+e.overallrating)||+e.overallrating<1||+e.overallrating>99)throw Error('Overall inválido');target=Math.round(+e.overallrating);}
   const changedPrimary=newPos[0]!==p.preferredposition1;
   // Recalculate from the permanent reference, including restoring attributes when rating returns.
   if((options.ratings!==false&&hasRating&&target!==old)||changedPrimary){
    const result=R.evolve(ref,target,+newPos[0]);
    for(const a of ATTR){const before=p[a],after=result.player[a];if(before!==after){p[a]=after;changes.push(a+':'+before+'>'+after);}}
    if(p.modifier!==result.player.modifier){stats.calibrados++;changes.push('modifier:'+p.modifier+'>'+result.player.modifier);p.modifier=result.player.modifier;}
    if(result.calibrationResidual)stats.residual++;
    p.overallrating=String(target);stats.atributos+=changes.filter(x=>!x.startsWith('modifier:')).length;
    if(R.rating(p,+newPos[0],+p.modifier)!==target)throw Error('Verificación de overall fallida');
    if(old!==target)stats.overalls++;
    affected.add(src);affected.add(d);
   }
   if(newPos.join('/')!==oldPos){PK.forEach((x,i)=>p[x]=newPos[i]);stats.posiciones++;affected.add(src);affected.add(d);}
   if(src!==d){r.teamid=d;r.position='29';if(d===FREE){r.jerseynumber='99';stats.libres++;}stats.transferencias++;affected.add(src);affected.add(d);}
   if(src!==d||old!==target||oldPos!==newPos.join('/')||changes.length)audit.push({playerid:k,desde:src,hacia:d,overallAntes:old,overallDespues:target,posAntes:oldPos,posDespues:newPos.join('/'),atributos:changes.join('; ')});
  }catch(err){issues.push('Jugador '+(k||e.playerid)+': '+err.message);}
 }
 const roster=new Map();
 for(const [k,links] of linkBy)for(const r of links){if(!roster.has(r.teamid))roster.set(r.teamid,[]);roster.get(r.teamid).push(r);if(!oldTeam.has(k))oldTeam.set(k,r.teamid);}
 for(const club of clubs){
  const rows=roster.get(club)||[];
  if(rows.length>LIMIT){
   const count=rows.length-LIMIT;stats.clubesExcedidos++;stats.excedentes+=count;
   if(!options.overflow){issues.push('Club '+club+' ('+tm.get(club).teamname+'): '+rows.length+' jugadores, máximo '+LIMIT);continue;}
   let gks=rows.filter(r=>goalie(r,pm)).length;
   const candidates=rows.filter(r=>seen.has(r.playerid)).sort((a,b)=>-compareQuality(a,b,pm));
   let released=0;
   for(const r of candidates){if(released>=count)break;if(goalie(r,pm)&&gks<=1)continue;
    if(goalie(r,pm))gks--;rows.splice(rows.indexOf(r),1);r.teamid=FREE;r.position='29';r.jerseynumber='99';
    if(!roster.has(FREE))roster.set(FREE,[]);roster.get(FREE).push(r);released++;affected.add(club);stats.libres++;
    audit.push({playerid:r.playerid,desde:club,hacia:FREE,overallAntes:pm.get(r.playerid).overallrating,overallDespues:pm.get(r.playerid).overallrating,atributos:'Excedente de cupo autorizado'});
   }
   if(released<count)issues.push('Club '+club+': no hay suficientes jugadores LUF liberables sin perjudicar el portero.');
  }
  if(rows.length<18)issues.push('Club '+club+' ('+tm.get(club).teamname+'): solo '+rows.length+' jugadores (mínimo 18).');
  if(!rows.some(r=>goalie(r,pm)))issues.push('Club '+club+' ('+tm.get(club).teamname+'): sin portero.');
 }
 const roles=t.cols.filter(k=>k==='captainid'||k.endsWith('takerid'));
 for(const club of affected){if(!clubs.has(club))continue;
  const rows=roster.get(club)||[],prev=oldRoster.get(club)||[],team=tm.get(club);
  if(rows.length<18||rows.length>LIMIT||!rows.some(r=>goalie(r,pm)))continue;
  const slots=[...new Set(prev.map(r=>+r.position).filter(x=>x<28))].sort(cmp);
  if(slots.length!==11||slots[0]!==0){issues.push('Club '+club+': esquema original inválido; no se inventa alineación.');continue}
  const starters=assign(slots,[...rows].sort((a,b)=>cmp(a.playerid,b.playerid)),pm,oldTeam);
  if(!goalie(starters[0],pm)||starters.slice(1).some(r=>goalie(r,pm))){issues.push('Club '+club+': guardameta no asignado');continue;}
  starters.forEach((r,i)=>r.position=String(slots[i]));
  const tail=rows.filter(r=>!starters.includes(r)).sort((a,b)=>compareQuality(a,b,pm));
  const bench=Math.min(tail.length,Math.max(7,prev.filter(r=>r.position==='28').length));
  tail.forEach((r,i)=>r.position=i<bench?'28':'29');
  const ordered=[...rows].sort((a,b)=>Number(oldTeam.get(b.playerid)===club)-Number(oldTeam.get(a.playerid)===club)||compareQuality(a,b,pm));
  const used=new Set(),fix=[];
  for(const r of ordered){if(+r.jerseynumber>=1&&+r.jerseynumber<=99&&!used.has(+r.jerseynumber))used.add(+r.jerseynumber);else fix.push(r);}
  for(const r of fix){let n=1;while(used.has(n))n++;r.jerseynumber=String(n);used.add(n);}
  for(const k of roles){if(starters.some(r=>r.playerid===team[k]))continue;
   const attr=k==='captainid'?'overallrating':k.includes('penalty')?'penalties':k.includes('corner')?'crossing':k.includes('longkick')?'longpassing':'freekickaccuracy';
   team[k]=[...starters].sort((a,b)=>value(pm.get(b.playerid),attr)-value(pm.get(a.playerid),attr)||cmp(a.playerid,b.playerid))[0].playerid;
  }
  const before=team.overallrating;
  const est=Math.floor([...rows].sort((a,b)=>compareQuality(a,b,pm)).slice(0,16).reduce((n,r)=>n+value(pm.get(r.playerid),'overallrating'),0)/16);
  if(options.teamRatings!==false)team.overallrating=team.matchdayoverallrating=String(est);
  stats.clubesActualizados++;
  teamAudit.push({teamid:club,nombre:team.teamname,jugadores:rows.length,overallAntes:before,estimado:est,overallGuardado:team.overallrating,overallLUF:cm.get(club).overallrating??cm.get(club).overall??'',dorsalesCorregidos:fix.length});
  if(new Set(starters.map(r=>r.position)).size!==11||used.size!==rows.length||roles.some(k=>!starters.some(r=>r.playerid===team[k])))issues.push('Control de alineación fallido: '+club);
 }
 if(stats.residual)warnings.push(stats.residual+' jugadores: la referencia tenía un overall no reproducible con modifier ±5; se limitó la calibración y se alcanzó el objetivo ajustando atributos.');
 if(stats.excedentes&&options.overflow)warnings.push(stats.excedentes+' excedentes previstos: los agentes libres en FIFA pueden diferir de LUF.');
 warnings.push('El overall de club es una estimación (promedio entero inferior de los 16 mejores), no una fórmula oficial confirmada.');
 validateSchema(p,'players');validateSchema(l,'teamplayerlinks');validateSchema(t,'teams');
 const detail=Object.entries(stats).map(([k,v])=>k+': '+v).join('\n')+'\n\nINCIDENCIAS ('+issues.length+')\n'+issues.join('\n')+'\n\nOBSERVACIONES\n'+warnings.join('\n');
 return {ok:!issues.length,stats,issues,warnings,detail,players:p,links:l,teams:t,audit:tsv(audit,['playerid','desde','hacia','overallAntes','overallDespues','posAntes','posDespues','atributos']),teamAudit:tsv(teamAudit,['teamid','nombre','jugadores','overallAntes','estimado','overallGuardado','overallLUF','dorsalesCorregidos'])};
}
root.SyncCore={sync,parse,serialize,decode,encode,positions,POS,ATTR};
})(typeof module!=='undefined'?module.exports:globalThis);
