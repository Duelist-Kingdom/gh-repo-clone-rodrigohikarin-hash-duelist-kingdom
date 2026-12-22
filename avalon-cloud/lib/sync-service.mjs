import {createHash} from 'node:crypto';
import {validateSnapshot,validateTransition} from './shared/cloud-snapshot.mjs';
export const hash=value=>createHash('sha256').update(value).digest('hex');
const invalid=(message,status=400)=>{throw Object.assign(Error(message),{status});};
async function bodyJson(request){
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')invalid('Envie o corpo no formato application/json.',415);
  const limit=3_200_000;
  if(Number(request.headers.get('content-length'))>limit)invalid('Dados grandes demais.',413);
  const reader=request.body?.getReader();const parts=[];let size=0;
  if(reader)try{for(;;){const {done,value}=await reader.read();if(done)break;
    size+=value.byteLength;if(size>limit){await reader.cancel().catch(()=>{});invalid('Dados grandes demais.',413);}parts.push(value);
  }}finally{reader.releaseLock();}
  try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{invalid('JSON inválido.');}
}
export async function sync(db,request){
  const key=request.headers.get('authorization')||'';
  if(!/^Bearer av_[a-f0-9]{64}$/.test(key))return Response.json({error:'Chave de conexão inválida.'},{status:401});
  const result=await db.execute({sql:'SELECT * FROM cloud_stores WHERE token_hash=?',args:[hash(key.slice(7))]});
  const store=result.rows[0];
  if(!store||!store.active)return Response.json({error:'Conexão revogada ou loja suspensa.'},{status:403});
  if(request.method==='GET')return Response.json({storeId:store.id,storeName:store.name,revision:store.revision,
    snapshot:store.snapshot?JSON.parse(store.snapshot):null},{headers:{'Cache-Control':'no-store'}});
  if(request.method!=='PUT')return Response.json({error:'Método não permitido.'},{status:405});
  const input=await bodyJson(request);
  if(!input||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(input.requestId||''))invalid('Revisão ou identificador inválido.');
  try{validateSnapshot(input.snapshot);}catch{invalid('Dados incompatíveis com o formato Avalon.');}
  const body=JSON.stringify(input.snapshot),fingerprint=hash(body);
  if(store.last_request===input.requestId){
    if(store.last_hash!==fingerprint)return Response.json({error:'Identificador de envio reutilizado com dados diferentes.'},{status:409});
    return Response.json({revision:store.revision});
  }
  if(store.snapshot){
    const previous=JSON.parse(store.snapshot);
    try{validateTransition(previous,input.snapshot);}catch{invalid('O histórico ou os saldos conflitam com a loja online. Nada foi alterado.',409);}
  }
  const updated=await db.execute({sql:`UPDATE cloud_stores SET snapshot=?,name=?,revision=revision+1,
    last_request=?,last_hash=?,updated=? WHERE id=? AND active=1 AND revision=? AND token_hash=?`,
    args:[body,input.snapshot.profile.name,input.requestId,fingerprint,new Date().toISOString(),store.id,input.expectedRevision,store.token_hash]});
  if(!updated.rowsAffected)return Response.json({error:'Conflito de revisão. O site mudou; nenhum dado foi sobrescrito.'},{status:409});
  return Response.json({revision:input.expectedRevision+1});
}
