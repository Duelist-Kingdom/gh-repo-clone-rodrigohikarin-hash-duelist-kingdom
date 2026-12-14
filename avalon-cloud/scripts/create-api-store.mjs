/* Bootstrap para o administrador, executado no servidor/ambiente confiável.
 * A credencial de banco vem de variáveis de ambiente, nunca do navegador. */
import fs from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
import {database} from '../lib/database.mjs';
import {hash} from '../lib/sync-service.mjs';
const [name,owner]=process.argv.slice(2);
if(!name?.trim()||name.length>80||!owner?.trim()||owner.length>160)
  throw Error('Uso: node --env-file=.env.local scripts/create-api-store.mjs "Nome da loja" "ID do proprietário"');
const db=await database(),id=randomUUID(),token='av_'+randomBytes(32).toString('hex');
await fs.mkdir('.private',{recursive:true});
const filename='.private/connection-'+id+'.json';
await db.execute({sql:'INSERT INTO cloud_stores(id,owner,name,token_hash,updated) VALUES(?,?,?,?,?)',
  args:[id,owner,name.trim(),hash(token),new Date().toISOString()]});
await fs.writeFile(filename,JSON.stringify({storeId:id,name,token},null,2),{flag:'wx',mode:0o600});
console.log('Loja criada. A chave está somente em '+filename+'. Não publique esse arquivo.');
db.close();
