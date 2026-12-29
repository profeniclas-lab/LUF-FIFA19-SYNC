/* Browser interface, local IndexedDB and ZIP export. */
'use strict';
const C=globalThis.SyncCore,$=id=>document.getElementById(id);
let base=null,reference=null,output=null,pending=null;
const names={players:'players.txt',links:'teamplayerlinks.txt',teams:'teams.txt'};
const status=(s,bad=false)=>{$('progress').textContent=s;$('progress').className=bad?'bad':''};
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('luf-fifa19-sync',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});}
async function dbGet(){const db=await openDB();return new Promise((res,rej)=>{const tx=db.transaction('data'),q=tx.objectStore('data').get('snapshot');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);tx.oncomplete=()=>db.close();});}
async function dbPut(snapshot){const db=await openDB();return new Promise((res,rej)=>{const tx=db.transaction('data','readwrite');if(snapshot)tx.objectStore('data').put(snapshot,'snapshot');else tx.objectStore('data').delete('snapshot');tx.oncomplete=()=>{db.close();res()};tx.onerror=()=>{db.close();rej(tx.error)};tx.onabort=()=>{db.close();rej(tx.error)};});}
function updateBase(){ $('baseState').textContent=base?'Base local cargada. Referencia: '+(reference?'conservada por separado':'pendiente')+'.':'Sin base local guardada.';$('backup').disabled=!base;$('forget').disabled=!base;$('saveBase').disabled=!pending; }
function invalidate(){output=null;$('download').disabled=true;$('adopt').disabled=true;$('summary').classList.add('hidden');}
async function read(id){const f=$(id).files[0];if(!f)throw Error('Falta seleccionar '+id);return C.decode(await f.arrayBuffer());}
async function getCurrent(){const selected=Object.keys(names).filter(id=>$(id).files.length);if(selected.length&&selected.length!==3)throw Error('Seleccioná las tres tablas de FIFA juntas.');if(selected.length===3){const data=Object.fromEntries(await Promise.all(Object.keys(names).map(async k=>[k,await read(k)])));return data;}if(!base)throw Error('Cargá primero las tres tablas FIFA.');return base;}
function metric(title,value){const e=document.createElement('div');e.className='panel metric';const a=document.createElement('small'),b=document.createElement('strong');a.textContent=title;b.textContent=String(value);e.append(a,b);return e;}
async function analyze(){
 invalidate();$('analyze').disabled=true;status('Leyendo y validando archivos…');
 try{
  const current=await getCurrent(),ref=$('reference').files.length?await read('reference'):reference||current.players;
  const [luf,clubs]=await Promise.all([read('luf'),read('clubs')]);await new Promise(r=>setTimeout(r,20));
  output=C.sync({...current,luf,clubs,reference:ref},{positions:$('positions').checked,ratings:$('ratings').checked,overflow:$('overflow').checked,teamRatings:$('teamRatings').checked});
  pending={base:current,reference:ref};updateBase();
  const s=output.stats;
  $('metrics').replaceChildren(...[['Jugadores LUF',s.jugadores],['Transferencias LUF',s.transferencias],['Overalls ajustados',s.overalls],['Posiciones ajustadas',s.posiciones],['Clubes actualizados',s.clubesActualizados],['Excedentes',s.excedentes],['Incidencias',output.issues.length]].map(([k,v])=>metric(k,v)));
  $('report').textContent=output.detail;$('summary').classList.remove('hidden');
  $('download').disabled=!output.ok;$('adopt').disabled=!output.ok;
  status(output.ok?'Auditoría superada. Podés descargar el paquete.':'Importación bloqueada. Revisá las incidencias.',!output.ok);
 }catch(e){status('Error: '+e.message,true)}finally{$('analyze').disabled=false;}
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
const enc=new TextEncoder();
function zip(files){
 const chunks=[],central=[];let offset=0,cs=0;
 for(const [name,value] of Object.entries(files)){
  const n=enc.encode(name),b=typeof value==='string'?enc.encode(value):value,crc=crc32(b);
  const h=new Uint8Array(30+n.length),d=new DataView(h.buffer);d.setUint32(0,0x04034b50,true);d.setUint16(4,20,true);d.setUint16(6,0x800,true);d.setUint32(14,crc,true);d.setUint32(18,b.length,true);d.setUint32(22,b.length,true);d.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),v=new DataView(c.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,b.length,true);v.setUint32(24,b.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);c.set(n,46);
  chunks.push(h,b);central.push(c);offset+=h.length+b.length;cs+=c.length;
 }
 const e=new Uint8Array(22),v=new DataView(e.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,cs,true);v.setUint32(16,offset,true);
 return new Blob([...chunks,...central,e],{type:'application/zip'});
}
function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function exportFiles(){if(!output?.ok)return;const files={};for(const k of Object.keys(names))files['IMPORTAR/'+names[k]]=C.encode(C.serialize(output[k]));files['AUDITORIA/resumen.txt']=output.detail;files['AUDITORIA/jugadores.tsv']=output.audit;files['AUDITORIA/clubes.tsv']=output.teamAudit;files['LEEME.txt']='Hacé una copia del Squad. Importá las tres tablas en Revolution DB Master 19 y guardá en un Squad nuevo. No importes la carpeta de auditoría. Probá primero en amistoso; no se ha validado este Squad dentro del juego. Si tus préstamos no están vacíos, vacialos en una copia antes de sincronizar.\n';download('LUF_FIFA19_SYNC_importacion.zip',zip(files));}
async function persist(snapshot){await dbPut(snapshot);base=snapshot.base;reference=snapshot.reference;pending=null;for(const k of ['players','links','teams','reference'])$(k).value='';updateBase();}
$('analyze').onclick=analyze;
$('download').onclick=exportFiles;
$('saveBase').onclick=async()=>{if(!pending)return;try{if(base&&!confirm('¿Guardar estas tablas como base actual? La referencia anterior se conserva salvo que hayas seleccionado otra explícitamente.'))return;await persist(pending);status('Base actual y referencia guardadas en este navegador.');}catch(e){status('No se pudo guardar: '+e.message,true)}};
$('adopt').onclick=async()=>{if(!output?.ok)return;if(!confirm('Usá esta opción solamente después de importar y comprobar el Squad en FIFA 19. ¿Confirmás que funcionó?'))return;try{const snapshot={base:Object.fromEntries(Object.keys(names).map(k=>[k,C.serialize(output[k])])),reference:pending?.reference||reference};if(!snapshot.reference)throw Error('Falta referencia');await persist(snapshot);invalidate();status('Resultado guardado como base actual. La referencia original se mantiene.');}catch(e){status('No se pudo guardar: '+e.message,true)}};
$('backup').onclick=()=>{if(!base)return;download('LUF_FIFA19_SYNC_respaldo.zip',zip({...Object.fromEntries(Object.keys(names).map(k=>['BASE/'+names[k],C.encode(base[k])])), 'REFERENCIA/players.txt':C.encode(reference||base.players)}));};
$('forget').onclick=async()=>{if(!confirm('¿Eliminar únicamente la copia local de este navegador? Conservá un respaldo ZIP.'))return;try{await dbPut(null);base=reference=pending=null;invalidate();updateBase();status('Copia local eliminada.');}catch(e){status(e.message,true)}};
for(const k of ['players','links','teams','reference','luf','clubs','positions','ratings','overflow','teamRatings'])$(k).addEventListener('change',()=>{invalidate();status('Archivos u opciones modificados. Volvé a analizar.');pending=null;updateBase();});
dbGet().then(s=>{if(s){base=s.base;reference=s.reference;}updateBase();}).catch(e=>{updateBase();$('baseState').textContent='Almacenamiento local no disponible; podés usar archivos manualmente.'});
