import {createClient} from '@libsql/client/web';
let db,ready;
export async function database(){
  if(!process.env.TURSO_DATABASE_URL || !process.env.TURSO_AUTH_TOKEN)
    throw Object.assign(Error('Banco online ainda não configurado. Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN.'),{status:503});
  if(!db)db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
  if(!ready)ready=db.execute(`CREATE TABLE IF NOT EXISTS cloud_stores(
    id TEXT PRIMARY KEY,owner TEXT NOT NULL,name TEXT NOT NULL,
    snapshot TEXT,revision INTEGER NOT NULL DEFAULT 0,active INTEGER NOT NULL DEFAULT 1,
    token_hash TEXT UNIQUE,last_request TEXT,last_hash TEXT,updated TEXT NOT NULL)`)
    .catch(e=>{ready=null;throw e;});
  await ready;return db;
}
