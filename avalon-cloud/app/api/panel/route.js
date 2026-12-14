import {auth,currentUser} from '@clerk/nextjs/server';
import {randomUUID,randomBytes} from 'node:crypto';
import {database} from '../../../lib/database.mjs';
import {hash} from '../../../lib/sync-service.mjs';
import {mutate,standings} from '../../../lib/mutations.mjs';
import {GAMES} from '../../../lib/shared/core/swiss-core.mjs';
export const runtime='nodejs',dynamic='force-dynamic';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function handler(request){
  try{
    if(!process.env.CLERK_SECRET_KEY)return json({error:'Autenticação online ainda não configurada.'},503);
    const {userId}=await auth();if(!userId)return json({error:'Entre com sua conta.'},401);
    const user=await currentUser();
    const admin=!!process.env.AVALON_ADMIN_EMAIL&&user?.emailAddresses.some(e=>e.verification?.status==='verified'&&e.emailAddress.toLowerCase()===process.env.AVALON_ADMIN_EMAIL.toLowerCase());
    const db=await database();
    if(request.method==='GET'){
      const id=new URL(request.url).searchParams.get('store');
      if(!id){const rows=await db.execute(admin?'SELECT id,name,revision,active FROM cloud_stores ORDER BY name':{sql:'SELECT id,name,revision,active FROM cloud_stores WHERE owner=? ORDER BY name',args:[userId]});return json({stores:rows.rows,admin,games:GAMES});}
      const row=(await db.execute({sql:'SELECT * FROM cloud_stores WHERE id=?',args:[id]})).rows[0];
      if(!row||(!admin&&row.owner!==userId))return json({error:'Sem acesso à loja.'},403);
      const snapshot=row.snapshot?JSON.parse(row.snapshot):null;
      return json({id:row.id,name:row.name,revision:row.revision,active:row.active,snapshot,
        events:snapshot?standings(snapshot):[]});
    }
    if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
    const raw=await request.text();if(Buffer.byteLength(raw)>3_200_000)return json({error:'Dados grandes demais.'},413);
    const b=JSON.parse(raw);
    if(b.action==='create-store'){
      if(typeof b.name!=='string'||b.name.trim().length<2||b.name.length>80)throw Error('Nome da loja inválido.');
      const count=await db.execute({sql:'SELECT count(*) n FROM cloud_stores WHERE owner=?',args:[userId]});
      if(Number(count.rows[0].n)>=20)throw Error('Limite de lojas da conta atingido.');
      const id=randomUUID();await db.execute({sql:'INSERT INTO cloud_stores(id,owner,name,updated) VALUES(?,?,?,?)',args:[id,userId,b.name.trim(),new Date().toISOString()]});return json({id});
    }
    const row=(await db.execute({sql:'SELECT * FROM cloud_stores WHERE id=?',args:[b.store]})).rows[0];
    if(!row||(!admin&&row.owner!==userId))return json({error:'Sem acesso à loja.'},403);
    if(b.action==='suspend'){
      if(!admin)return json({error:'Somente o administrador pode suspender lojas.'},403);
      await db.execute({sql:'UPDATE cloud_stores SET active=? WHERE id=?',args:[b.active?1:0,row.id]});return json({ok:true});
    }
    if(!row.active)return json({error:'Loja suspensa. Contate o administrador.'},403);
    if(b.action==='token'){
      const token='av_'+randomBytes(32).toString('hex');
      await db.execute({sql:'UPDATE cloud_stores SET token_hash=? WHERE id=?',args:[hash(token),row.id]});
      return json({token});
    }
    if(!row.snapshot)throw Error('Vincule o aplicativo e envie a loja primeiro. Depois você poderá editar os dados pelo site.');
    if(row.revision!==b.revision)return json({error:'Dados mudaram em outra sessão. Atualize a página antes de tentar novamente.'},409);
    const updated=mutate(JSON.parse(row.snapshot),b);
    const result=await db.execute({sql:'UPDATE cloud_stores SET snapshot=?,name=?,revision=revision+1,last_request=NULL,last_hash=NULL,updated=? WHERE id=? AND revision=? AND active=1',args:[JSON.stringify(updated),updated.profile.name,new Date().toISOString(),row.id,b.revision]});
    if(!result.rowsAffected)return json({error:'Conflito de edição; nenhum dado foi sobrescrito.'},409);
    return json({ok:true});
  }catch(error){return json({error:error.status===503?error.message:error.message||'Não foi possível concluir.'},error.status||400);}
}
export const GET=handler,POST=handler;
