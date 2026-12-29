/* LUF-FIFA19-SYNC v0.1. No network, no persistent storage. */
'use strict';
const FREE=111592;
const fifaPos={POR:0,LD:3,DFC:5,LI:7,MD:12,MC:14,MI:16,MCO:18,DC:25};
const $=id=>document.getElementById(id);
let output=null;
function reportLine(lines,message){if(lines.length<250)lines.push(message);}
function utf16Read(buf) {
 const bytes=new Uint8Array(buf);
 if(bytes.length>=2&&bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes.subarray(2));
 if(bytes.length>=2&&bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes.subarray(2));
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');
}
async function fileText(id){const el=$(id);if(!el.files.length)throw Error('Falta seleccionar: '+id);return utf16Read(await el.files[0].arrayBuffer());}
function parseTSV(text,name){
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/).filter(x=>x.trim().length);
 if(lines.length<2)throw Error(name+': falta contenido.');
 const cols=lines[0].split('\t').map(v=>v.trim().toLowerCase());
 if(new Set(cols).size!==cols.length)throw Error(name+': encabezados repetidos.');
 if(!cols.includes('playerid')&&!cols.includes('teamid'))throw Error(name+': encabezados incorrectos.');
 const rows=lines.slice(1).map((line,i)=>{
  const vals=line.split('\t');
  if(vals.length!==cols.length)throw Error(name+': columnas incorrectas en línea '+(i+2));
  return Object.fromEntries(cols.map((key,j)=>[key,vals[j].trim()]));
 });
 return {cols,rows};
}
function requireCols(table,columns,name){for(const col of columns)if(!table.cols.includes(col))throw Error(name+': falta '+col);}
function numberId(value,desc){if(!/^\d+$/.test(String(value)))throw Error(desc+': ID inválido ('+value+')');return Number(value);}
function getRolePositions(original,r){
 const p1=String(r.position1??r.preferredposition1??'').toUpperCase().trim();
 const p2=String(r.position2??r.preferredposition2??'').toUpperCase().trim();
 if(!p1)return null;
 if(!(p1 in fifaPos))throw Error('Posición LUF no reconocida: '+p1);
 if(p2 && !(p2 in fifaPos))throw Error('Segunda posición LUF no reconocida: '+p2);
 const primary=fifaPos[p1],secondary=p2?fifaPos[p2]:-1;
 const originals=['preferredposition1','preferredposition2','preferredposition3','preferredposition4'].map(key=>Number(original[key])).filter(x=>Number.isInteger(x)&&x>=0);
 const newKeys=[primary,...(secondary>=0&&secondary!==primary?[secondary]:[])];
 // Reserve slot 3 for the displaced original primary. FIFA uses -1 for empty.
 const rest=originals.filter(x=>!newKeys.includes(x));
 if(secondary<0){
   // With only one LUF position, preserve original second position when valid,
   // unless it equals the displaced original first position.
   const secondOrig=originals.find((x,i)=>i>0 && x!==primary && x!==originals[0]);
   if(secondOrig!==undefined){newKeys.push(secondOrig);}
   else newKeys.push(-1);
 }else if(newKeys.length===1)newKeys.push(-1);
 for(const v of rest)if(newKeys.length<4 && !newKeys.includes(v))newKeys.push(v);
 while(newKeys.length<4)newKeys.push(-1);
 return newKeys.slice(0,4);
}
function metric(title,value,kind){const item=document.createElement('div');item.className='panel';item.style.margin='0';item.innerHTML='<small></small><div style="font-weight:850;font-size:25px"></div>';item.children[0].textContent=title;item.children[1].textContent=String(value);if(kind)item.children[1].className=kind;return item;}
function serializeTSV(table){const lines=[table.cols.join('\t')];for(const row of table.rows)lines.push(table.cols.map(key=>row[key]??'').join('\t'));return lines.join('\r\n')+'\r\n';}
function encodeUTF16LE(text){const bytes=new Uint8Array(2+text.length*2);bytes[0]=255;bytes[1]=254;for(let i=0;i<text.length;i++){let n=text.charCodeAt(i);bytes[2+i*2]=n&255;bytes[3+i*2]=n>>8;}return bytes;}
function downloadFile(name,blob){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
async function analyze(){
 output=null;$('download').disabled=true;$('summary').classList.add('hidden');$('progress').textContent='Leyendo archivos...';$('analyze').disabled=true;
 try{
  const [pText,lText,tText,uText,cText]=await Promise.all(['players','links','teams','luf','clubs'].map(fileText));
  const [players,links,teams,luf,clubs]=[[pText,'FIFA players'],[lText,'FIFA links'],[tText,'FIFA teams'],[uText,'LUF players'],[cText,'LUF clubs']].map(([s,n])=>parseTSV(s,n));
  requireCols(players,['playerid','overallrating','preferredposition1','preferredposition2','preferredposition3','preferredposition4'],'FIFA players');
  requireCols(links,['playerid','teamid','artificialkey','position','jerseynumber'],'FIFA links');
  requireCols(teams,['teamid'],'FIFA teams');
  requireCols(luf,['playerid','teamid'],'LUF players');
  requireCols(clubs,['teamid'],'LUF clubs');
  if(links.rows.length!==27000)throw Error('Esperaba 27.000 filas en teamplayerlinks.txt. Se detectaron '+links.rows.length+'. No se modificó nada.');
  const clubIds=new Set(clubs.rows.map(x=>numberId(x.teamid,'Club LUF')));
  if(clubIds.has(FREE))throw Error('LUF clubs incluye el ID de libres 111592; eliminá esa fila del listado de clubes.');
  if(clubIds.size!==clubs.rows.length)throw Error('IDs repetidos en clubes LUF.');
  const fifaTeams=new Set(teams.rows.map(x=>numberId(x.teamid,'Equipo FIFA')));
  for(const id of clubIds)if(!fifaTeams.has(id))throw Error('El equipo LUF '+id+' no existe en la tabla FIFA de equipos.');
  const playerById=new Map();
  for(const p of players.rows){const id=Number(p.playerid);if(id>0){if(playerById.has(id))throw Error('Jugador FIFA repetido: '+id);playerById.set(id,p);}}
  const clubRows=new Map();
  for(const r of links.rows){const id=Number(r.playerid),team=Number(r.teamid);if(id>0 && (clubIds.has(team)||team===FREE)){if(!clubRows.has(id))clubRows.set(id,[]);clubRows.get(id).push(r);}}
  const seen=new Set(),audit=[],issues=[],counts={all:0,transfers:0,free:0,position:0,unchanged:0,unresolved:0,overallPending:0};
  const selection=$('positions').checked,freeChange=$('allowFree').checked;
  for(const entry of luf.rows){
   const id=numberId(entry.playerid,'LUF playerid'),destination=numberId(entry.teamid,'LUF teamid');
   if(id===0){issues.push('ID cero no admitido en LUF.');counts.unresolved++;continue;}
   if(seen.has(id)){issues.push('LUF contiene jugador duplicado: '+id);counts.unresolved++;continue;}
   seen.add(id);counts.all++;
   if(!clubIds.has(destination)&&destination!==FREE){issues.push('Jugador '+id+': destino '+destination+' no está en los clubes LUF.');counts.unresolved++;continue;}
   const source=clubRows.get(id)||[];
   const fifaPlayer=playerById.get(id);
   if(!fifaPlayer){issues.push('Jugador '+id+' no existe en players.txt FIFA.');counts.unresolved++;continue;}
   const current=source.length===1?Number(source[0].teamid):null;
   if(source.length!==1){issues.push('Jugador '+id+': '+source.length+' vínculos de club/libre en FIFA; transferencia omitida por ambigüedad.');counts.unresolved++;continue;}
   if(destination===FREE&&!freeChange){counts.unchanged++;continue;}
   if(destination!==current){
     source[0].teamid=String(destination);
     if(destination===FREE){source[0].position='29';source[0].jerseynumber='99';counts.free++;}
     else if(current===FREE){source[0].position='29';source[0].jerseynumber='99';}
     counts.transfers++;reportLine(audit,'TRANSFERENCIA '+id+' · '+current+' → '+destination);
   }else counts.unchanged++;
   if(selection){
     const proposed=getRolePositions(fifaPlayer,entry);
     if(proposed){
       const old=['preferredposition1','preferredposition2','preferredposition3','preferredposition4'].map(k=>Number(fifaPlayer[k]));
       if(proposed.some((v,j)=>v!==old[j])){
        ['preferredposition1','preferredposition2','preferredposition3','preferredposition4'].forEach((k,j)=>fifaPlayer[k]=String(proposed[j]));
        counts.position++;reportLine(audit,'POSICIONES '+id+' · '+old.join('/')+' → '+proposed.join('/'));
       }
     }
   }
   if(entry.overallrating!==undefined&&entry.overallrating!==''){
     if(!Number.isFinite(Number(entry.overallrating))){issues.push('Jugador '+id+': overall LUF inválido.');}
     else if(Math.round(Number(entry.overallrating))!==Number(fifaPlayer.overallrating))counts.overallPending++;
   }
  }
  // Ensure no team link uniquely points to a player that LUF has placed at another club.
  const activePerTeam=new Map();
  for(const r of links.rows){const tid=Number(r.teamid);if(clubIds.has(tid)){activePerTeam.set(tid,(activePerTeam.get(tid)||0)+1);}}
  const crowded=[...activePerTeam].filter(x=>x[1]>33).sort((a,b)=>b[1]-a[1]);
  if(crowded.length)issues.push('Clubes con más de 33 vínculos (no ajustados automáticamente): '+crowded.slice(0,20).map(x=>x.join(':')).join(', '));
  const summary=[
    'Jugadores LUF: '+counts.all,'Clubes LUF: '+clubIds.size,'Jugadores FIFA activos: '+playerById.size,
    'Transferencias registradas: '+counts.transfers,'Nuevos agentes libres: '+counts.free,
    'Cambios de posiciones: '+counts.position,'Overalls distintos pendientes (no aplicados): '+counts.overallPending,
    'Jugadores sin transferencia segura: '+counts.unresolved,
    'Clubes con más de 33 vínculos: '+crowded.length,'Filas de vínculos FIFA conservadas: '+links.rows.length,
    '', 'NOTA: una transferencia no cambia automáticamente el once inicial del equipo.',
    'NOTA: no se modifica el overall ni los atributos hasta validar el motor completo.','',
    'INCIDENCIAS: '+issues.length,...issues.slice(0,150),'',
    'MUESTRA DE CAMBIOS:',...audit
  ].join('\n');
  output={
   players:encodeUTF16LE(serializeTSV(players)),links:encodeUTF16LE(serializeTSV(links)),
   teams:encodeUTF16LE(serializeTSV(teams)),audit:summary,
   counts,issues
  };
  $('metrics').replaceChildren(...[
   metric('Jugadores leídos',counts.all),metric('Transferencias',counts.transfers,'good'),
   metric('Posiciones cambiadas',counts.position),metric('Overalls por sincronizar',counts.overallPending),
   metric('Casos sin resolver',counts.unresolved,counts.unresolved?'bad':'good'),metric('Clubes > 33 jugadores',crowded.length,crowded.length?'bad':'good')
  ]);
  $('report').textContent=summary;$('summary').classList.remove('hidden');$('download').disabled=!!counts.unresolved||!!crowded.length;
  $('progress').textContent=(counts.unresolved||crowded.length)?'Auditoría completada. Corregí los conflictos antes de generar importación.':'Auditoría completada. Los archivos están preparados para descargar.';
 }catch(e){$('progress').textContent='Error: '+(e?.message||e);$('progress').className='bad';}
 finally{$('analyze').disabled=false;}
}
$('analyze').addEventListener('click',analyze);
$('reset').addEventListener('click',()=>{output=null;$('download').disabled=true;$('summary').classList.add('hidden');$('progress').textContent='';$('progress').className='';});
$('download').addEventListener('click',()=>{
 if(!output||output.counts.unresolved||output.issues.some(x=>x.startsWith('Clubes con más')))return;
 // Download the only modified import tables. The user imports these separately in DB Master.
 downloadFile('playersoriginal_LUF_SYNC.txt',new Blob([output.players],{type:'application/octet-stream'}));
 setTimeout(()=>downloadFile('teamplayerlinks_LUF_SYNC.txt',new Blob([output.links],{type:'application/octet-stream'})),650);
 setTimeout(()=>downloadFile('LUF_AUDITORIA.txt',new Blob([output.audit],{type:'text/plain;charset=utf-8'})),1300);
});
