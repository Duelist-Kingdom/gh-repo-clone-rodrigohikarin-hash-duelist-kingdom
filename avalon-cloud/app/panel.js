'use client';
import {useEffect,useState} from 'react';
import {UserButton} from '@clerk/nextjs';
const games={yugioh:'Yu-Gi-Oh!',pokemon:'Pokémon',onepiece:'One Piece',lorcana:'Lorcana',digimon:'Digimon',magic:'Magic',riftbound:'Riftbound',gundam:'Gundam',other:'Outros / bebidas'};
const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cents=value=>Math.round(Number(value)*100);
async function api(body,store){
  const response=await fetch('/api/panel'+(store?'?store='+encodeURIComponent(store):''),{
    cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Falha na conexão.');return data;
}
export default function Dashboard(){
  const [stores,setStores]=useState([]),[store,setStore]=useState(''),[data,setData]=useState(null);
  const [tab,setTab]=useState('connection'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [admin,setAdmin]=useState(false),[secret,setSecret]=useState(''),[editing,setEditing]=useState(null),[eventId,setEventId]=useState('');
  const [gameConfigs,setGameConfigs]=useState({}),[newGame,setNewGame]=useState('pokemon');
  async function loadStores(){try{const next=await api();setStores(next.stores);setAdmin(next.admin);setGameConfigs(next.games||{});setStore(current=>current||next.stores[0]?.id||'');}catch(e){setMessage(e.message);}}
  useEffect(()=>{loadStores();},[]);
  useEffect(()=>{let alive=true;setData(null);setSecret('');setEditing(null);setEventId('');
    if(store)api(null,store).then(d=>{if(alive)setData(d);}).catch(e=>{if(alive)setMessage(e.message);});return()=>{alive=false;};},[store]);
  async function act(body){setBusy(true);setMessage('Salvando…');try{
    const result=await api({store,revision:data?.revision,...body});
    if(body.action==='create-store'){setStore(result.id);await loadStores();}
    else if(body.action==='token')setSecret(result.token);
    else setData(await api(null,store));
    setMessage('Salvo. No Windows, use Website e sincronização → Receber alterações do site.');return true;
  }catch(e){setMessage(e.message);return false;}finally{setBusy(false);}}
  const snapshot=data?.snapshot,products=snapshot?.tables.shop_products||[],wallets=snapshot?.tables.shop_wallets||[],events=data?.events||[];
  const event=events.find(e=>e.id===eventId);
  const options=(rows,label)=>rows.map(r=><option key={r.id} value={r.id}>{label(r)}</option>);
  function download(){const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=url;link.download='avalon-loja-online.json';link.click();URL.revokeObjectURL(url);}
  return <main>
    <header><img src="/avalon.png" alt="Avalon, espada na pedra"/><div><h1>AVALON CLOUD</h1><p>Sua loja e seus torneios, conectados ao Windows.</p></div><div className="account"><UserButton/></div></header>
    <div className="actions"><select aria-label="Loja" value={store} onChange={e=>setStore(e.target.value)}><option value="">Selecione uma loja</option>{options(stores,r=>r.name+(r.active?'':' · suspensa'))}</select>
      <button disabled={busy} onClick={async()=>{if(store)try{setData(await api(null,store));setMessage('Dados atualizados.');}catch(e){setMessage(e.message);}}}>Atualizar</button>
      {data&&<span className="badge">Revisão {data.revision} · {data.active?'Ativa':'Suspensa'}</span>}</div>
    <form onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);await act({action:'create-store',name:f.get('name')});}}><label>Nova loja<input name="name" required maxLength="80" placeholder="Nome da sua loja"/></label><button disabled={busy}>Criar loja</button></form>
    {message&&<p role="status" className="message">{message}</p>}
    {data&&<><nav>{[['connection','Conexão Windows'],['products','Produtos e estoque'],['credits','Clientes e créditos'],['events','Torneios e resultados'],['history','Extratos']].map(([key,title])=><button key={key} onClick={()=>setTab(key)} aria-pressed={tab===key}>{title}</button>)}</nav>
      {tab==='connection'&&<section><h2>Conecte esta loja ao Avalon Windows</h2><ol><li>Gere uma chave abaixo.</li><li>No aplicativo, abra <b>Website e sincronização → Configurar conexão</b>.</li><li>Cole o endereço deste site e a chave.</li><li>Use <b>Enviar loja para o site</b> uma vez para trazer seus dados existentes.</li><li>Depois de editar aqui, use <b>Receber alterações do site</b> no aplicativo.</li></ol>
        <p>O envio inclui jogadores, torneios, estoque, créditos e extratos. A sincronização é manual. Se os dois lados mudarem, a operação é bloqueada para preservar os dados.</p>
        <button disabled={busy||!data.active} onClick={()=>{if(window.confirm('Gerar uma chave nova? A anterior deixará de funcionar.'))act({action:'token'});}}>Gerar / renovar chave de conexão</button>
        {secret&&<div><p>Guarde esta chave no aplicativo. Ela só é mostrada agora; permite ler e editar esta loja.</p><code className="secret">{secret}</code></div>}
        <p><button disabled={!snapshot} onClick={download}>Baixar cópia dos dados online</button></p>
        {admin&&<button disabled={busy} onClick={()=>act({action:'suspend',active:!data.active})}>{data.active?'Suspender loja':'Reativar loja'}</button>}
      </section>}
      {tab!=='connection'&&!snapshot&&<section><h2>Aguardando o primeiro envio do Windows</h2><p>Configure a conexão e envie a loja do aplicativo. Seus dados aparecerão aqui sem criar saldos ou torneios duplicados.</p></section>}
      {snapshot&&tab==='products'&&<section><h2>Produtos e estoque</h2>
        <form key={editing?.id||'new-product'} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);
          if(await act({action:'product',id:editing?.id,name:f.get('name'),sku:f.get('sku'),category:f.get('category'),game:f.get('game'),price:cents(f.get('price')),cost:cents(f.get('cost')),active:f.get('active')==='on'}))setEditing(null);}}>
          <label>Produto<input name="name" required maxLength="120" defaultValue={editing?.name}/></label>
          <label>SKU<input name="sku" required maxLength="40" defaultValue={editing?.sku}/></label>
          <label>Categoria<input name="category" required maxLength="60" defaultValue={editing?.category||'Booster'}/></label>
          <label>Jogo<select name="game" defaultValue={editing?.game||'other'}>{Object.entries(games).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
          <label>Preço (R$)<input type="number" min="0" max="10000000" step="0.01" name="price" defaultValue={(editing?.price||0)/100} required/></label>
          <label>Custo (R$)<input type="number" min="0" max="10000000" step="0.01" name="cost" defaultValue={(editing?.cost||0)/100} required/></label>
          <label>Ativo<input name="active" type="checkbox" defaultChecked={!!editing?.active}/></label><button disabled={busy||!data.active}>{editing?'Salvar edição':'Cadastrar produto'}</button>{editing&&<button type="button" onClick={()=>setEditing(null)}>Cancelar edição</button>}
        </form>
        <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:'stock',id:f.get('id'),delta:Number(f.get('delta')),reason:f.get('reason')});}}>
          <label>Produto<select name="id" required>{options(products,p=>p.name+' · '+p.sku)}</select></label><label>Entrada (+) / saída (−)<input name="delta" type="number" step="1" required/></label><label>Motivo<input name="reason" required maxLength="240"/></label><button disabled={busy||!data.active}>Movimentar estoque</button></form>
        <div className="table"><table><thead><tr><th>Produto</th><th>Categoria</th><th>Estoque</th><th>Venda</th><th>Situação</th><th/></tr></thead><tbody>{products.map(p=><tr key={p.id}><td>{p.name}</td><td>{p.category}</td><td>{p.stock}</td><td>{money(p.price)}</td><td>{p.active?'Ativo':'Inativo'}</td><td><button onClick={()=>setEditing(p)}>Editar</button></td></tr>)}</tbody></table></div>
      </section>}
      {snapshot&&tab==='credits'&&<section><h2>Clientes e créditos</h2>
        <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:'customer',name:f.get('name')});}}><label>Nome do cliente<input name="name" maxLength="120" required/></label><button disabled={busy||!data.active}>Cadastrar cliente</button></form>
        <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),wallet=wallets.find(w=>w.id===f.get('id'));act({action:'credit',id:wallet.id,delta:wallet.unit==='brl'?cents(f.get('delta')):Number(f.get('delta')),reason:f.get('reason')});}}>
          <label>Cliente / créditos do sistema<select name="id" required>{options(wallets,w=>w.name+' · '+(w.unit==='brl'?'Reais':'Unidades'))}</select></label>
          <label>Entrada (+) / utilização (−)<input name="delta" type="number" step="0.01" required/></label><label>Motivo<input name="reason" required maxLength="240"/></label><button disabled={busy||!data.active||!wallets.length}>Registrar crédito / utilização</button></form>
        <div className="table"><table><thead><tr><th>Cliente</th><th>Saldo</th><th>Tipo</th></tr></thead><tbody>{wallets.map(w=><tr key={w.id}><td>{w.name}</td><td>{w.unit==='brl'?money(w.balance):w.balance}</td><td>{w.unit==='brl'?'Reais':'Créditos do sistema'}</td></tr>)}</tbody></table></div>
      </section>}
      {snapshot&&tab==='events'&&<section><h2>Torneios e resultados</h2><p>Importe torneios pelo JSON exportado pelo Avalon. Eventos novos são adicionados; os existentes são preservados.</p>
        <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:'create-event',name:f.get('name'),game:newGame,format:f.get('format'),date:f.get('date'),rounds:Number(f.get('rounds')),capacity:Number(f.get('capacity')),reference:f.get('reference'),percentageModel:f.get('percentageModel'),stopAtUndefeated:f.get('stopAtUndefeated')==='true'});}}>
          <label>Novo torneio<input name="name" maxLength="120" required/></label><label>Data<input name="date" type="date" required/></label>
          <label>Jogo<select value={newGame} onChange={e=>setNewGame(e.target.value)}>{Object.entries(games).filter(([id])=>id!=='other').map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
          <label>Formato<select name="format" key={newGame}>{(gameConfigs[newGame]?.formats||[]).map(f=><option key={f}>{f}</option>)}</select></label>
          <label>Rodadas suíças<input name="rounds" type="number" min="1" max="20" defaultValue="3" required/></label><label>Capacidade<input name="capacity" type="number" min={newGame==='magic'?8:4} max="2048" defaultValue="32" required/></label>
          {['magic','riftbound','gundam'].includes(newGame)&&<label>Regulamento anunciado<input name="reference" required maxLength="500"/></label>}
          {newGame==='riftbound'&&<label>Convenção anunciada<select name="percentageModel"><option value="wins">Vitórias, sem piso</option><option value="points33">Pontos, piso 33%</option></select></label>}
          {newGame==='gundam'&&<label>Rodadas anunciadas<select name="stopAtUndefeated"><option value="false">Quantidade fixa</option><option value="true">Encerrar com um invicto</option></select></label>}
          <button disabled={busy||!data.active}>Criar torneio suíço</button></form>
        <input type="file" accept=".json,application/json" aria-label="Importar torneios JSON" disabled={busy||!data.active} onChange={async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>3e6)throw Error('Limite de arquivo: 3 MB.');const parsed=JSON.parse(await file.text());await act({action:'import-events',events:parsed.events});}catch(error){setMessage(error.message);}finally{e.target.value='';}}}/>
        <p><label>Torneio<select value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Selecione</option>{options(events,e=>e.date+' · '+e.name)}</select></label></p>
        {event&&<><p>{games[event.event.game]||'Yu-Gi-Oh!'} · {event.status} · {event.event.players.length} jogadores</p>
          {event.status==='open'&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:'player',id:eventId,name:f.get('name'),rankingId:f.get('rankingId')});}}><label>Jogador<input name="name" required maxLength="120"/></label><label>ID de ranking<input name="rankingId" required maxLength="80"/></label><button disabled={busy||!data.active}>Inscrever jogador</button></form>}
          <div className="table"><table><thead><tr><th>Posição</th><th>Jogador</th><th>Pontos</th></tr></thead><tbody>{event.standings.map(p=><tr key={p.id}><td>{p.rank}</td><td>{p.name}</td><td>{p.points}</td></tr>)}</tbody></table></div>
          <h3>Resultados da fase suíça</h3><p className="muted">Resultados de torneios em andamento podem ser editados aqui. Encerramento, pareamentos, Top Cut e regras do evento permanecem no aplicativo.</p>
          {event.event.matches.map((m,index)=><form key={index} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act({action:'result',id:eventId,index,result:f.get('result'),gamesA:Number(f.get('gamesA')||0),gamesB:Number(f.get('gamesB')||0)});}}>
            <span>Rodada {m.round}, mesa {m.table}: {event.event.players.find(p=>p.id===m.a)?.name} × {event.event.players.find(p=>p.id===m.b)?.name||'Bye'}</span>
            <select name="result" defaultValue={m.result} aria-label="Resultado"><option value="">Pendente</option><option value="a">Vitória A</option><option value="b">Vitória B</option><option value="draw">Empate</option>{event.event.game==='yugioh'&&<option value="double">Derrota dupla</option>}</select>
            {['magic','riftbound'].includes(event.event.game)&&<><label>Jogos A<input name="gamesA" type="number" min="0" max="2" defaultValue={m.gamesA||0}/></label><label>Jogos B<input name="gamesB" type="number" min="0" max="2" defaultValue={m.gamesB||0}/></label></>}
            <button disabled={busy||!data.active||event.status!=='live'||m.phase==='cut'||!m.b}>Salvar resultado</button></form>)}</>}
      </section>}
      {snapshot&&tab==='history'&&<section><h2>Extratos preservados</h2><p>Lançamentos são acrescentados ao histórico. Saldos não são editados diretamente.</p><div className="table"><table><thead><tr><th>Data</th><th>Motivo</th><th>Movimentação</th><th>Tipo</th></tr></thead><tbody>{[...snapshot.tables.shop_movements].sort((a,b)=>b.created.localeCompare(a.created)).map(m=><tr key={m.id}><td>{new Date(m.created).toLocaleString('pt-BR')}</td><td>{m.reason}</td><td>{m.unit==='brl'?money(m.delta):m.delta}</td><td>{m.unit}</td></tr>)}</tbody></table></div></section>}
    </>}
  </main>;
}
