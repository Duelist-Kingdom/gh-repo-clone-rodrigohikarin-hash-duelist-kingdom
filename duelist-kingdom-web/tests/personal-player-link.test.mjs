import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture } from './helpers/calendar-fixture.mjs';

test('Vínculo pessoal: apenas a própria conta e espaço, sem alterar placares ou dar acesso a outras lojas', async()=>{
 const f=await calendarFixture();
 try {
  const {owner,other}=f.accounts, id='TESTE-M50-001';
  const e={id:'demo',name:'Simulação',date:'2026-11-01',status:'done',game:'yugioh',players:[
   {id:'p',name:'Duelista 01',rankingId:id},{id:'q',name:'Duelista 02',rankingId:'TESTE-M50-002'}],
   matches:[{round:1,table:1,a:'p',b:'q',result:'a'}]};
  for(const scope of [owner.user.id,other.user.id,'qa-a']) f.sqlite.prepare('INSERT INTO tournaments(owner_id,id,name,event_date,status,data,updated_at) VALUES(?,?,?,?,?,?,?)').run(scope,e.id,e.name,e.date,e.status,JSON.stringify(e),e.date);
  const before=f.sqlite.prepare('SELECT * FROM tournaments').all();
  const read=actor=>f.call('/api/player-performance?from=2026-01&to=2026-12&game=yugioh',{actor});
  const link=(body={action:'link-personal',rankingId:id},options={})=>f.call('/api/player-identity',{actor:owner,method:'POST',body,...options});
  assert.equal((await (await read(owner)).json()).events.length,0);
  assert.equal((await f.call('/api/player-identity?personal=1')).status,401);
  const listing=await(await f.call('/api/player-identity?personal=1',{actor:owner})).json();
  assert.equal(listing.accountId,owner.user.id); assert.equal(listing.players.length,2);
  assert.equal((await f.call('/api/player-identity?personal=1&store=qa-a',{actor:owner})).status,400);
  assert.equal((await link(undefined,{requestOrigin:'https://other.test'})).status,403);
  assert.equal((await link({action:'link-personal',rankingId:id,user:other.user.id})).status,400);
  assert.equal((await link({action:'link-personal',rankingId:'ABSENT'})).status,404);
  assert.equal((await link(undefined,{headers:{'x-avalon-account':other.user.id}})).status,409);
  assert.equal((await link()).status,200); assert.equal((await link()).status,200);
  assert.equal((await link({action:'link-personal',rankingId:'TESTE-M50-002'})).status,409);
  const d=await(await read(owner)).json();
  assert.equal(d.events.length,1);assert.equal(d.events[0].scope,owner.user.id);assert.equal(d.totals.wins,1);
  assert.equal((await(await read(other)).json()).events.length,0);
  const event=d.events[0];
  const note=await f.call('/api/player-performance',{actor:owner,method:'PUT',body:{scope:event.scope,event:event.id,revision:0,eventRevision:event.eventRevision,deck:'Teste',goal:'',learning:''}});
  assert.equal(note.status,200);
  assert.deepEqual(f.sqlite.prepare('SELECT * FROM tournaments').all(),before);
  assert.equal(f.sqlite.prepare('SELECT count(*) n FROM avalon_player_links').get().n,0);
 } finally { f.sqlite.close(); }
});
