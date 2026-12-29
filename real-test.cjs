'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {SyncCore:C}=require('./sync-core.js');
const {Fifa19Rating:R}=require('./rating-engine.js');
const args=process.argv.slice(2);
if(args.length!==5){console.log('Uso: node real-test.cjs players.txt teamplayerlinks.txt teams.txt LUF_players.tsv LUF_clubs.tsv');process.exit(2)}
const [players,links,teams,luf,clubs]=args.map(f=>C.decode(fs.readFileSync(f)));
const input={players,links,teams,luf,clubs,reference:players};
const initial=C.sync(input);console.log('Bloqueo de excedentes:',initial.stats.clubesExcedidos,'incidencias:',initial.issues.length,initial.issues.slice(0,3));assert.equal(initial.ok,false);
const out=C.sync(input,{overflow:true});console.log('Sincronización de exportación real:',out.stats,out.issues.slice(0,10));
assert.equal(out.ok,true,out.issues.join('\n'));
const p=C.parse(players,'original'),l=C.parse(links,'original'),t=C.parse(teams,'original');
assert.deepEqual(p.rows,out.players.rows);
const clubSet=new Set(C.parse(clubs,'club',true).rows.map(x=>x.teamid??x.id_club_fifa));clubSet.add('111592');
assert.equal(out.links.rows.length,l.rows.length);
assert.equal(out.teams.rows.length,t.rows.length);
for(let i=0;i<l.rows.length;i++){const a=l.rows[i],b=out.links.rows[i];assert.equal(a.artificialkey,b.artificialkey);assert.equal(a.playerid,b.playerid);if(!clubSet.has(a.teamid))assert.deepEqual(a,b);else for(const k of l.cols)if(!['teamid','jerseynumber','position'].includes(k))assert.equal(a[k],b[k]);}
for(let i=0;i<t.rows.length;i++)if(!clubSet.has(t.rows[i].teamid))assert.deepEqual(t.rows[i],out.teams.rows[i]);
const pm=new Map(p.rows.map(x=>[x.playerid,x]));
const LUF=C.parse(luf,'luf',true);
const posReverse=Object.fromEntries(Object.entries(C.POS).map(([n,x])=>[x,n]));
const special={2:'LD',8:'LI',10:'MC',21:'DC',23:'MD',27:'MI'};
const expanded='playerid\tteamid\toverallrating\tposition1\tposition2\n'+LUF.rows.map((e,i)=>{const q=pm.get(e.playerid),pos=+q.preferredposition1,ov=+q.overallrating;return [e.playerid,e.teamid,i%7===0?Math.min(97,ov+2):ov,posReverse[pos]||special[pos],''].join('\t')}).join('\n');
const full=C.sync({...input,luf:expanded},{overflow:true});console.log('Exportación ampliada simulada:',full.stats,full.issues.slice(0,10));assert.equal(full.ok,true,full.issues.join('\n'));
const fp=new Map(full.players.rows.map(x=>[x.playerid,x]));
const ep=C.parse(expanded,'LUF',true).rows;
for(const e of ep){const a=pm.get(e.playerid),b=fp.get(e.playerid);assert.equal(b.overallrating,e.overallrating);assert.equal(+b.preferredposition1,C.POS[e.position1]);const sp=+a.preferredposition1;if(Object.hasOwn(special,sp))assert.equal(+b.preferredposition3,sp);
 if(a.overallrating!==b.overallrating||a.preferredposition1!==b.preferredposition1)assert.equal(R.rating(b),+e.overallrating);
 for(const k of p.cols)if(![...C.ATTR,'modifier','overallrating','preferredposition1','preferredposition2','preferredposition3','preferredposition4'].includes(k))assert.equal(a[k],b[k]);
}
for(const table of [full.players,full.links,full.teams])assert.deepEqual(C.parse(C.decode(C.encode(C.serialize(table))),table.name),table);
const again=C.sync({...input,luf:expanded,players:C.serialize(full.players),links:C.serialize(full.links),teams:C.serialize(full.teams)},{overflow:true});assert.equal(again.ok,true,again.issues.join('\n'));assert.deepEqual(again.players.rows,full.players.rows);console.log('Repetición: atributos idénticos.');
