import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createClient} from '@libsql/client';
import {libsqlDatabase} from '../lib/libsql-database.mjs';
import {s3Bucket} from '../lib/s3-bucket.mjs';
import {runtimeEnvironment} from '../lib/vercel-runtime.mjs';
import {createAvalonAuth} from '../lib/avalon-auth.mjs';
import {avalonApi} from '../lib/avalon-api.mjs';
import {randomBytes} from 'node:crypto';

test('SQLite remoto: parâmetros, JSON, metadados e rollback atômico',async()=>{
 const client=createClient({url:'file::memory:'});
 try {
  const db=libsqlDatabase(client);
  await db.exec('CREATE TABLE example(id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
  const inserted=await db.prepare('INSERT INTO example(data) VALUES(?)').bind('{"points":10}').run();
  assert.equal(inserted.meta.changes,1);
  assert.equal(await db.prepare("SELECT json_extract(data,'$.points') AS n FROM example").first('n'),10);
  await assert.rejects(db.batch([db.prepare('INSERT INTO example VALUES(2,?)').bind('{}'),db.prepare('INSERT INTO example VALUES(1,?)').bind('{}')]));
  assert.equal(await db.prepare('SELECT count(*) n FROM example').first('n'),1);
  assert.equal((await db.prepare('UPDATE example SET data=? WHERE id=?').bind('{}',999).run()).meta.changes,0);
 } finally {client.close();}
});

test('Autenticação e permissões usam o adaptador da Vercel',async()=>{
 const client=createClient({url:'file::memory:'});
 try {
  const db=libsqlDatabase(client);
  for(const file of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())await db.exec(fs.readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
  const origin='http://127.0.0.1:5199';
  const context={db,bucket:null,auth:createAvalonAuth(db,{secret:randomBytes(48).toString('base64url'),baseURL:origin,local:true})};
  const call=(path,options={})=>avalonApi(context,new Request(origin+path,options));
  const signup=await call('/api/avalon-auth/sign-up/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Teste Vercel',email:'vercel@example.test',password:'OnlyLocalTest!2026'})});
  assert.equal(signup.status,200);
  const cookie=signup.headers.get('set-cookie').split(';')[0];
  const me=await call('/api/avalon-me',{headers:{cookie}});assert.equal(me.status,200);assert.equal((await me.json()).user.email,'vercel@example.test');
  const forged=await call('/api/avalon-me',{headers:{'oai-authenticated-user-id':'forged','x-avalon-account':'forged'}});assert.equal(forged.status,401);
  const unauthenticated=await call('/api/player-performance');assert.equal(unauthenticated.status,401);
 } finally {client.close();}
});

test('Imagens privadas mantêm conteúdo e distinguem ausência de falha de acesso',async()=>{
 const objects=new Map();
 const client={async send(command){const {Key,Body,ContentType}=command.input;const name=command.constructor.name;
  if(name==='PutObjectCommand'){objects.set(Key,{Body,ContentType});return {ETag:'test-etag'};}
  if(name==='DeleteObjectCommand'){objects.delete(Key);return {};}
  if(!objects.has(Key))throw Object.assign(Error('missing'),{name:'NoSuchKey'});
  const object=objects.get(Key);return {ETag:'test-etag',ContentType:object.ContentType,Body:{transformToWebStream:()=>new Response(object.Body).body}};
 }};
 const bucket=s3Bucket({AVALON_S3_BUCKET:'test-only'},client);
 assert.equal(await bucket.head('missing'),null);
 await bucket.put('photo',new Uint8Array([1,2,3]),{httpMetadata:{contentType:'image/png'}});
 assert.equal((await bucket.head('photo')).httpMetadata.contentType,'image/png');
 assert.deepEqual([...new Uint8Array(await new Response((await bucket.get('photo')).body).arrayBuffer())],[1,2,3]);
 await bucket.delete('photo');assert.equal(await bucket.get('photo'),null);
 const denied=s3Bucket({AVALON_S3_BUCKET:'test-only'},{send:async()=>{throw Object.assign(Error('denied'),{$metadata:{httpStatusCode:403}});}});
 await assert.rejects(denied.head('photo'));
});

test('Produção recusa banco local e configuração incompleta',()=>{
 assert.throws(()=>runtimeEnvironment({}),/Configure/);
 assert.throws(()=>runtimeEnvironment({NODE_ENV:'production',AVALON_LOCAL:'1',AVALON_DATABASE_URL:'file:test.db',AVALON_AUTH_URL:'https://example.test',AVALON_AUTH_SECRET:'test'}),/remota segura/);
});
