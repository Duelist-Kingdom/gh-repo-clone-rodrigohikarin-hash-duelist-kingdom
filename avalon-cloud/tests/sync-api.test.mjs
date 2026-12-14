import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {handleSync} from '../lib/sync-http.mjs';
import {hash} from '../lib/sync-service.mjs';
import {TABLES} from '../lib/shared/cloud-snapshot.mjs';
import {GET as health} from '../app/api/sync/health/route.js';

function fixture(){
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec(`CREATE TABLE cloud_stores(id TEXT PRIMARY KEY,owner TEXT,name TEXT,snapshot TEXT,revision INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1,token_hash TEXT,last_request TEXT,last_hash TEXT,updated TEXT)`);
  const tokens=['av_'+'a'.repeat(64),'av_'+'b'.repeat(64)];
  for(let i=0;i<2;i++)sqlite.prepare('INSERT INTO cloud_stores(id,name,owner,token_hash) VALUES(?,?,?,?)').run('store'+i,'Loja '+i,'owner'+i,hash(tokens[i]));
  const db={async execute(input){const {sql,args}=typeof input==='string'?{sql:input,args:[]}:input;
    return /^SELECT/i.test(sql.trim())?{rows:sqlite.prepare(sql).all(...args)}:{rowsAffected:Number(sqlite.prepare(sql).run(...args).changes)};}};
  const request=(method='GET',body,token=tokens[0],headers={})=>new Request('https://avalon.example/api/sync',{
    method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},
    ...(body===undefined?{}:{body:typeof body==='string'?body:JSON.stringify(body)})});
  const call=(...args)=>handleSync(request(...args),async()=>db);
  const snapshot={version:1,profile:{name:'Loja de teste'},tables:Object.fromEntries(Object.keys(TABLES).map(k=>[k,[]]))};
  return {sqlite,tokens,db,request,call,snapshot};
}
test('API: autenticação antes do banco, métodos e falhas sem credenciais na resposta',async()=>{
  let connections=0;const resolve=async()=>{connections++;throw Error('libsql://secret/?authToken=PRIVATE');};
  let r=await handleSync(new Request('https://avalon.example/api/sync'),resolve);
  assert.equal(r.status,401);assert.equal(connections,0);assert.ok(r.headers.get('cache-control').includes('no-store'));
  r=await handleSync(new Request('https://avalon.example/api/sync',{method:'POST'}),resolve);
  assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, PUT');assert.equal(connections,0);
  r=await handleSync(new Request('https://avalon.example/api/sync',{headers:{Authorization:'Bearer av_'+'a'.repeat(64)}}),resolve);
  assert.equal(r.status,503);assert.ok(!(await r.text()).includes('PRIVATE'));
});
test('API: isolamento por loja, revisão atômica, repetição, revogação e formatos inválidos',async()=>{
  const f=fixture();
  try{
    let r=await f.call();assert.equal(r.status,200);assert.equal((await r.json()).storeId,'store0');
    const payload={snapshot:f.snapshot,expectedRevision:0,requestId:randomUUID()};
    r=await f.call('PUT',payload);assert.equal(r.status,200);assert.equal((await r.json()).revision,1);
    r=await f.call('PUT',payload);assert.equal((await r.json()).revision,1);
    r=await f.call('PUT',{...payload,snapshot:{...f.snapshot,profile:{name:'Diferente'}}});assert.equal(r.status,409);
    r=await f.call('PUT',{...payload,requestId:randomUUID()});assert.equal(r.status,409);
    r=await f.call('GET',undefined,f.tokens[1]);const other=await r.json();assert.equal(other.storeId,'store1');assert.equal(other.snapshot,null);
    r=await f.call('PUT','{');assert.equal(r.status,400);
    r=await f.call('PUT',payload,f.tokens[0],{'Content-Type':'text/plain'});assert.equal(r.status,415);
    r=await f.call('PUT',{...payload,expectedRevision:-1});assert.equal(r.status,400);
    r=await f.call('PUT',{...payload,requestId:'-'.repeat(36)});assert.equal(r.status,400);
    r=await f.call('PUT',payload,f.tokens[0],{'Content-Length':'3200001'});assert.equal(r.status,413);
    r=await f.call('PUT',' '.repeat(3_200_001));assert.equal(r.status,413);
    const simultaneous=await Promise.all(['A','B'].map(name=>f.call('PUT',{
      snapshot:{...f.snapshot,profile:{name}},expectedRevision:1,requestId:randomUUID()})));
    assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,409]);
    r=await f.call('GET',undefined,'av_'+'c'.repeat(64));assert.equal(r.status,403);
    f.sqlite.prepare('UPDATE cloud_stores SET active=0 WHERE id=?').run('store0');
    r=await f.call();assert.equal(r.status,403);
    assert.equal(f.sqlite.prepare('SELECT revision FROM cloud_stores WHERE id=?').get('store0').revision,2);
  }finally{f.sqlite.close();}
});
test('API: diagnóstico informa protocolo sem expor credenciais ou prometer conexão ao banco',async()=>{
  const result=health(),body=await result.json();
  assert.ok([200,503].includes(result.status));assert.equal(body.protocol,1);
  assert.equal(body.databaseConnectionVerified,false);
  assert.deepEqual(Object.keys(body).sort(),['databaseConnectionVerified','protocol','service','status','synchronization']);
  assert.ok(result.headers.get('cache-control').includes('no-store'));
});
