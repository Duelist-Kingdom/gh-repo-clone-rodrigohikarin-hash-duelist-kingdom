import {randomUUID} from 'node:crypto';
import {validateSnapshot,validateTransition} from './shared/cloud-snapshot.mjs';
import {gameOf,swissStandings,GAMES} from './shared/core/swiss-core.mjs';
import {validateEvent} from './shared/core/ranking.mjs';
export function mutate(original,body){
  const s=structuredClone(original), t=s.tables, now=new Date().toISOString();
  const text=(v,max=120)=>{if(typeof v!=='string'||!v.trim()||v.length>max)throw Error('Preencha o texto dentro do limite.');return v.trim();};
  const number=(v,max=1e9)=>{if(!Number.isSafeInteger(v)||v<0||v>max)throw Error('Valor inválido. Use inteiros em centavos/unidades.');return v;};
  const find=(table,id)=>{const row=t[table].find(r=>r.id===id);if(!row)throw Error('Cadastro não encontrado.');return row;};
  if(body.action==='product'){
    let p=t.shop_products.find(p=>p.id===body.id);
    if(!p){p={id:randomUUID(),stock:0,revision:0};t.shop_products.push(p);}
    const sku=text(body.sku,40).toUpperCase();
    if(!/^[A-Z0-9_.-]+$/.test(sku)||t.shop_products.some(r=>r!==p&&r.sku===sku))throw Error('SKU inválido ou já cadastrado.');
    if(body.game!=='other'&&!Object.hasOwn(GAMES,body.game))throw Error('Jogo inválido.');
    Object.assign(p,{sku,name:text(body.name),category:text(body.category,60),game:body.game,
      price:number(body.price),cost:number(body.cost),minimum:number(body.minimum||0,1e6),active:body.active?1:0,revision:p.revision+1,updated:now});
  }else if(body.action==='customer'){
    t.shop_wallets.push({id:randomUUID(),name:text(body.name),user:null,unit:'brl',balance:0,revision:1,updated:now});
  }else if(body.action==='credit'||body.action==='stock'){
    const stock=body.action==='stock',row=find(stock?'shop_products':'shop_wallets',body.id);
    if(!Number.isSafeInteger(body.delta)||!body.delta||Math.abs(body.delta)>1e9)throw Error('Informe uma movimentação válida.');
    const field=stock?'stock':'balance';row[field]+=body.delta;row.revision++;row.updated=now;
    t.shop_movements.push({id:randomUUID(),entity:row.id,unit:stock?'stock':row.unit,delta:body.delta,
      reason:text(body.reason,240),actor:'website',created:now,fingerprint:randomUUID(),applied:1});
  }else if(body.action==='create-event'){
    if(!Object.hasOwn(GAMES,body.game)||!GAMES[body.game].formats.includes(body.format))throw Error('Jogo ou formato inválido.');
    const e={id:randomUUID(),name:text(body.name),location:s.profile.name,date:text(body.date,10),time:'14:00',
      game:body.game,format:body.format,structure:'swiss',rounds:number(body.rounds,20),capacity:number(body.capacity,2048),
      roundMinutes:GAMES[body.game].minutes,status:'open',players:[],matches:[]};
    if(['magic','riftbound','gundam'].includes(body.game))e.rulesReference=text(body.reference,500);
    if(body.game==='riftbound')e.percentageModel=body.percentageModel;
    if(body.game==='gundam')e.stopAtUndefeated=body.stopAtUndefeated===true;
    validateEvent(e);t.tournaments.push({id:e.id,name:e.name,event_date:e.date,status:e.status,data:JSON.stringify(e),revision:1,updated_at:now});
  }else if(body.action==='player'){
    const row=find('tournaments',body.id),e=JSON.parse(row.data);
    if(e.status!=='open')throw Error('Inscrições estão encerradas.');
    const rankingId=text(body.rankingId,80);
    if(e.players.some(p=>p.rankingId?.trim().toUpperCase()===rankingId.toUpperCase()))throw Error('ID de ranking já inscrito neste torneio.');
    e.players.push({id:randomUUID(),name:text(body.name),rankingId});
    validateEvent(e);row.data=JSON.stringify(e);row.revision++;row.updated_at=now;
  }else if(body.action==='import-events'){
    if(!Array.isArray(body.events)||!body.events.length||body.events.length>100)throw Error('Arquivo de torneios inválido.');
    for(const e of body.events){validateEvent(e);if(t.tournaments.some(r=>r.id===e.id))throw Error('Torneio já cadastrado. Importe somente eventos novos.');
      t.tournaments.push({id:e.id,name:e.name,event_date:e.date,status:e.status,data:JSON.stringify(e),revision:1,updated_at:now});}
  }else if(body.action==='result'){
    const row=find('tournaments',body.id),e=JSON.parse(row.data);
    if(e.status!=='live')throw Error('Resultados só podem ser editados durante o torneio.');
    const match=e.matches[body.index];if(!match||match.phase==='cut')throw Error('Edite a fase eliminatória no aplicativo.');
    if(!['a','b','draw','double'].includes(body.result)||(body.result==='double'&&gameOf(e)!=='yugioh'))throw Error('Resultado inválido para este jogo.');
    match.result=body.result;
    if(['magic','riftbound'].includes(gameOf(e)))Object.assign(match,{gamesA:number(body.gamesA,2),gamesB:number(body.gamesB,2),gameDraws:0});
    validateEvent(e);row.data=JSON.stringify(e);row.revision++;row.updated_at=now;
  }else throw Error('Operação desconhecida.');
  validateSnapshot(s);validateTransition(original,s);return s;
}
export function standings(snapshot){return snapshot.tables.tournaments.map(row=>{const event=JSON.parse(row.data);
  return {id:row.id,name:row.name,date:row.event_date,status:row.status,event,standings:swissStandings(event)};});}
