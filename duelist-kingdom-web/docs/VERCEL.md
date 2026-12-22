# Preparação do Avalon para Vercel

Esta versão é uma cópia de migração. O site atual continua na hospedagem anterior. Não houve transferência de contas, imagens ou resultados reais.

## O que está adaptado

- Next.js em Node.js, sem exigir Cloudflare Workers na execução das rotas.
- HTML e menus atuais preservados, com importação dos arquivos HTML pelo Webpack.
- Banco SQLite/libSQL remoto por configuração, com as mesmas consultas e lotes atômicos dos serviços atuais. Compatível com provedores libSQL, como Turso; nenhuma conta foi contratada.
- Imagens em armazenamento S3 compatível e privado. O servidor continua conferindo as permissões antes de entregar as fotos e capas. Não criar um bucket público para os perfis.
- Autenticação própria Avalon, Google, recuperação Brevo e APIs do Windows preservadas.

## Configuração do projeto

1. Na Vercel, importe o repositório `Duelist-Kingdom/gh-repo-clone-rodrigohikarin-hash-duelist-kingdom`.
2. Escolha a ramificação `migracao/vercel`. Pasta raiz: `duelist-kingdom-web`.
3. Framework: Next.js. Node.js: 24.x. Instalação: `npm ci`. Build: `npm run build`. Saída: padrão do Next.js.
4. Cadastre as variáveis de `.env.example` no painel. Não coloque os valores em commits ou mensagens.
5. Comece com banco e bucket de homologação, separados da produção. Defina `AVALON_AUTH_URL` com o endereço HTTPS exato da implantação. Não derivar o endereço de login de cabeçalhos enviados pelo visitante.

## Variáveis

Obrigatórias: `AVALON_DATABASE_URL`, `AVALON_DATABASE_AUTH_TOKEN`, `AVALON_AUTH_URL`, `AVALON_AUTH_SECRET`.

Google: `AVALON_GOOGLE_CLIENT_ID`, `AVALON_GOOGLE_CLIENT_SECRET`. Autorizar no Google o novo domínio e o retorno `/api/avalon-auth/callback/google`.

E-mails: `AVALON_BREVO_API_KEY`, `AVALON_MAIL_FROM` (remetente já verificado).

Imagens: `AVALON_S3_ENDPOINT`, `AVALON_S3_REGION`, `AVALON_S3_BUCKET`, `AVALON_S3_ACCESS_KEY_ID`, `AVALON_S3_SECRET_ACCESS_KEY`. Credenciais limitadas ao bucket escolhido. O acesso às imagens passa pelas APIs autenticadas do Avalon.

`AVALON_LOCAL=1` aceita banco local somente fora da produção e fora da Vercel, para testes. Não usar arquivo SQLite local no servidor da Vercel.

## Transferência dos dados — etapa posterior

Antes de transferir: aprovar o provedor, exportar o banco e os objetos, planejar uma janela sem gravações e guardar uma cópia de segurança. Importar o banco conservando IDs, relações e hashes de senha, e copiar as imagens conservando as chaves dos objetos. Conferir o schema com as migrações `drizzle/*.sql`; não reaplicá-las indiscriminadamente a um banco já existente.

A mesma chave `AVALON_AUTH_SECRET` precisa ser preservada quando necessária para ler os tokens Google cifrados existentes. Não criar uma nova chave para substituir silenciosamente a produção. Cookies de sessão do domínio anterior não serão transferidos: os usuários entrarão novamente.

## Teste antes da troca

Validação desta preparação: 81 testes aprovados, incluindo o novo adaptador SQLite/libSQL, rollback de lotes, autenticação, recusa de identidade forjada e adaptador de imagens. Build Next.js aprovado e respostas HTTP locais conferidas, inclusive páginas HTML antigas e indisponibilidade segura sem serviços configurados.

Executar `npm test` e `npm run build` após novas alterações. Em homologação, conferir cadastro, login, redefinição de senha, Google, isolamento entre jogadores e lojas, fotos, imagens de eventos, torneios, créditos, rankings, metas e sincronização de pré-check-ins com o Windows. Atualizar o endereço de conexão do Windows somente após validar as APIs na nova hospedagem.

Os testes locais não substituem esses testes com os provedores reais. Não executar migrações automaticamente a cada implantação e não apontar prévias de desenvolvimento para o banco real.
