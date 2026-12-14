# Avalon Cloud

Painel web complementar ao Avalon Windows 2.18. Projeto JavaScript com Next.js,
Clerk e Turso. Este código não altera o site antigo hospedado no ChatGPT Sites.

## Estado desta entrega

O aplicativo e o protocolo de sincronização estão implementados. O painel
compila e o teste integrado usa banco isolado, sem credenciais reais.
**O acesso pela internet ainda depende de provisionar o banco Turso e publicar
este projeto na Vercel. Login e sincronização em produção não foram verificados.**
O projeto Vercel existente possui Clerk; não possui as duas variáveis Turso.

## Configuração da hospedagem

1. Use o projeto Vercel `avalon-tournament-store-manager`, na conta do proprietário.
2. Crie/conecte um banco Turso pela Marketplace da Vercel. Confirme o plano antes
   de provisionar se houver cobrança. Não use SQLite em disco efêmero de Functions.
3. Configure `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` como variáveis protegidas.
   Nunca cole as credenciais em código, GitHub ou chat.
4. Preserve `CLERK_SECRET_KEY` e `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` já provisionadas.
5. Configure `AVALON_ADMIN_EMAIL` com o email do proprietário. O painel só concede
   administração quando o Clerk confirma que esse email foi verificado.
6. Configure os caminhos Clerk de `.env.example`. Verifique também as origens
   e os domínios autorizados no projeto Clerk para o domínio final.
7. Publique esta pasta como projeto Next.js. Use Node.js 24, `npm ci` e
   `npm run build`. O diretório `build` é gerado pelo Next, não é um site estático.
8. A primeira requisição autenticada inicializa somente a tabela `cloud_stores`.
   Não há migração destrutiva, importação de dados reais no build ou conta padrão.

## Primeiro uso

Entre no painel com sua conta, crie uma loja e gere sua chave de conexão.
No Windows: Website e sincronização > Configurar conexão. Cole a origem HTTPS
do painel e a chave, que fica criptografada com Windows DPAPI por usuário.
Use Enviar loja para o site para inicializar os dados. O site não substitui uma
loja local na primeira conexão. Nunca vincule a mesma loja online a lojas locais
diferentes sem planejar a migração dos dados.

Depois edite produtos, estoque, clientes, créditos, cadastros de torneios,
inscrições e resultados suíços em andamento pelo painel. No Windows use Receber
alterações do site. O envio e recebimento são manuais, sem sincronização contínua.
O desktop continua responsável pelo pareamento, Top Cut, encerramento e PNGs.
Torneios completos também podem ser importados por JSON, sem substituir IDs
existentes. Os oito jogos usam as validações compartilhadas do desktop.

## Dados e consistência

São transportados perfil da loja, torneios, jogadores, produtos/estoque,
carteiras/extratos, inscrições, registros de fidelidade, configurações de divisão,
vínculos de catálogo e histórico de premiações antigas. Rankings são derivados
dos torneios no desktop, portanto não se sincronizam como saldo independente.
Logins, associações de usuários e tokens não são transportados.
A versão Windows 2.19 não exige ativação nem limita torneios por jogo.

Uma revisão controla toda a loja. Mudanças simultâneas dos dois lados bloqueiam
a operação, sem mesclar dinheiro automaticamente. Preserve cópias dos dois lados
e reconcilie as diferenças antes de prosseguir; não há botão para forçar saldo.
Receber dados gera backup SQLite automático e aplica tudo numa transação.
Extratos antigos são imutáveis; crédito/estoque só muda com novo lançamento.
Não há exclusão remota de carteiras/produtos existentes durante a sincronização.
O payload de uma loja é limitado a 3 MB e 20 mil linhas por tabela nesta edição.

A chave tem acesso completo a uma loja. Ela só aparece ao ser gerada, é armazenada
no servidor apenas como SHA-256 e pode ser revogada por renovação. Suspender a loja
bloqueia imediatamente novas chamadas dos dispositivos; o uso local offline não
é remotamente apagado ou suspenso. Esse vínculo não substitui licenciamento online.

## Desenvolvimento e testes

Mantenha `avalon-cloud` e `avalon-windows-native` lado a lado. `npm test` usa o teste
integrado da pasta Windows. Execute o build nativo antes, pois os testes verificam
também o backend efetivamente entregue no instalador.
`lib/shared/cloud-snapshot.mjs` e `lib/shared/core/*` são cópias de distribuição dos
contratos/regras do desktop. Depois de alterar esses arquivos na origem, copie-os
novamente antes de testar ou publicar. Não use `lib/shared` para inventar regras
diferentes entre site e desktop.

Checks realizados: compilação web, build Windows, validação dos oito jogos,
transferência de estoque/crédito/resultado, repetição idempotente, revogação,
conflitos, backup e rollback financeiro. Testes não simulam autenticação Clerk
real nem provam a configuração de um banco hospedado.
