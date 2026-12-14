/* Entrada HTTP reutilizável. A API autentica dispositivos por chave da loja,
 * independentemente da sessão do navegador ou do provedor de login do site. */
import {sync} from './sync-service.mjs';
export const validDeviceAuthorization=value=>/^Bearer av_[a-f0-9]{64}$/.test(value||'');
export function response(body,status=200,headers={}) {
  return Response.json(body,{status,headers:{'Cache-Control':'private, no-store',
    Vary:'Authorization','X-Content-Type-Options':'nosniff',...headers}});
}
export async function handleSync(request,getDatabase) {
  if(!['GET','PUT'].includes(request.method))return response({error:'Método não permitido.',code:'METHOD_NOT_ALLOWED'},405,{Allow:'GET, PUT'});
  if(!validDeviceAuthorization(request.headers.get('authorization')))
    return response({error:'Chave de conexão inválida.',code:'UNAUTHORIZED'},401,{'WWW-Authenticate':'Bearer realm="Avalon"'});
  let db;
  try {db=await getDatabase();}
  catch {return response({error:'O banco da API ainda não está disponível. Contate o administrador.',code:'DATABASE_UNAVAILABLE'},503);}
  try {
    const result=await sync(db,request);
    result.headers.set('Cache-Control','private, no-store');
    result.headers.set('Vary','Authorization');
    result.headers.set('X-Content-Type-Options','nosniff');
    return result;
  } catch(error) {
    if(error.status&&error.status<500)return response({error:error.message,code:error.code||'INVALID_REQUEST'},error.status);
    // Falhas do provedor nunca expõem SQL, URL do banco ou credenciais.
    return response({error:'Não foi possível concluir a operação. Consulte o estado antes de repetir o envio.',code:'SERVICE_UNAVAILABLE'},503);
  }
}
