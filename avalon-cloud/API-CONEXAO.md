# API de conexão Avalon

API JavaScript para o Avalon Windows 2.18 e para integração no website.
**Código pronto e testado localmente. Ainda não publicado em
https://duelist-kingdom.vercel.app.** O projeto desse domínio não está acessível
na conexão Vercel desta sessão. O projeto Avalon acessível também ainda não
possui `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`.

## Endpoints

| Método | Caminho | Função |
|---|---|---|
| GET | `/api/sync` | Consulta a revisão e recebe os dados da loja autorizada |
| PUT | `/api/sync` | Envia os dados completos com revisão esperada e identificador único |
| GET | `/api/sync/health` | Informa protocolo e presença da configuração do banco |

`health` não lê dados de lojas nem garante conectividade real com o banco.
`GET /api/sync` com uma chave válida confirma uma conexão efetiva.

## Autenticação

Envie `Authorization: Bearer av_<64 caracteres hexadecimais>` em cada requisição
de sincronização. O servidor armazena somente o SHA-256 da chave, associada a
uma única loja. Nunca aceite um `storeId` vindo do cliente como autorização.
Loja suspensa ou chave desconhecida/revogada recebe HTTP 403.

O endpoint não precisa da sessão do navegador. Se o site usa middleware de
login, deixe `/api/sync` e `/api/sync/health` fora do redirecionamento de login,
mantendo a validação Bearer implementada na API. `proxy.js` mostra essa separação.
Não coloque a chave do dispositivo em variáveis `NEXT_PUBLIC_*`, código cliente,
URLs ou repositórios. Não compartilhe uma única chave entre lojas diferentes.

## Contrato de envio

Cabeçalhos: `Content-Type: application/json` e `Authorization: Bearer ...`.

```json
{
  "expectedRevision": 0,
  "requestId": "UUID novo para este envio",
  "snapshot": {
    "version": 1,
    "profile": { "name": "Nome da loja" },
    "tables": { "cada tabela do contrato": [] }
  }
}
```

O exemplo é um resumo estrutural. Use as onze tabelas obrigatórias declaradas
em `lib/shared/cloud-snapshot.mjs` e descritas em `openapi.json`. O próprio
aplicativo produz o snapshot correto. Não envie SQL ou um arquivo SQLite bruto.
Proprietários, sessões de login, chaves e licenças ficam fora desse snapshot.

O servidor responde `{ "revision": 1 }` após aceitar o primeiro envio.
O GET responde `storeId`, `storeName`, `revision` e `snapshot`.
A revisão vale para toda a loja. Repetir o mesmo `requestId` com os mesmos dados
não cria outro lançamento. Reutilizar o identificador com dados diferentes ou
enviar uma revisão antiga retorna 409. O protocolo preserva o histórico
financeiro e exige lançamento correspondente para mudanças de crédito/estoque.

| Código | Significado |
|---|---|
| 400 | JSON, revisão, UUID ou dados inválidos |
| 401 | Cabeçalho de autorização ausente ou malformado |
| 403 | Chave desconhecida/revogada ou loja suspensa |
| 405 | Método não permitido |
| 409 | Revisão, histórico ou identificador em conflito |
| 413 | Corpo acima do limite |
| 415 | Corpo não enviado como application/json |
| 503 | Banco ou serviço indisponível |

Snapshot até 3 MB, envelope HTTP até 3,2 MB, no máximo 20 mil linhas por tabela
e mil produtos por loja. Sem cache de respostas autenticadas. Sem
redirecionamento da chave para outro domínio. Falhas não significam loja vazia.

## Instalação no website existente

O ZIP de integração contém somente a API e suas bibliotecas, não substitui a
página inicial do Duelist Kingdom. Para um projeto Next.js com App Router:

1. Copie `app/api/sync/` para a pasta de rotas correspondente (`app` ou `src/app`).
2. Copie `lib/sync-http.mjs`, `lib/sync-service.mjs`, `lib/database.mjs` e
   `lib/shared/` para o local referenciado pelas rotas. Preserve a estrutura ou
   ajuste os imports relativos se o projeto usar `src/`.
3. Adicione `@libsql/client` compatível com a versão indicada em
   `dependencias-api.json` e configure Node.js 24 no servidor.
4. Configure as variáveis protegidas `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`
   na Vercel. Não use SQLite em arquivo efêmero de Functions.
5. Confira o middleware conforme a seção de autenticação. Não substitua o login
   existente do site por um arquivo de configuração de exemplo.
6. Integre o cadastro da loja e a emissão/renovação de chaves ao backend
   autenticado do site. O painel Avalon Cloud já contém essa implementação
   em `app/api/panel/route.js`. Para bootstrap por um administrador, há o
   script `scripts/create-api-store.mjs`, que salva a chave em `.private/`.
7. Publique as alterações e teste as requisições com uma loja de demonstração.

O schema atual do banco da API é inicializado de modo aditivo pelo módulo
`database.mjs`. Ele não migra automaticamente os dados existentes do seu site.
Para o site alimentar o desktop, as alterações do site precisam atualizar o
snapshot/revisão da mesma loja, usando as validações compartilhadas e uma
atualização condicional atômica. `lib/mutations.mjs` e a rota do painel completo
são a referência. Apenas instalar uma rota não sincroniza um banco externo
que tenha outro schema. Solicite o repositório para adaptar esse mapeamento.

## No aplicativo Windows

Em Website e sincronização > Configurar conexão, cole a origem HTTPS do website
e a chave da loja. Faça o primeiro envio pelo aplicativo para inicializar a loja
online. Depois use Receber alterações do site. A chave fica protegida pelo
Windows DPAPI. A sincronização é manual e o recebimento cria backup antes de
aplicar os dados. No Windows 2.19, não há ativação trial nem limite de torneios por jogo.

## Validação

`node --test tests/sync-api.test.mjs` verifica autenticação, isolamento entre
lojas, revisão, repetição, revogação, formatos e limite de corpo. `npm test`
também roda o fluxo integrado site/Windows no projeto complementar.
Os testes usam banco isolado. Não comprovam configuração de produção,
autenticação do provedor do website ou disponibilidade no domínio desejado.
