# Cadastro e login

O Avalon oferece `/login.html`, `/cadastro.html` e `/conta.html`, usando o provider do Duelist Kingdom. Na publicação, os caminhos podem ser normalizados para `/login`, `/cadastro` e `/conta`. O cabeçalho inicial exibe os acessos de entrada e cadastro; com sessão válida, exibe Minha conta. A página de conexão aponta para o mesmo fluxo.

Organizadores validam um convite em `POST /auth/organizer-invites/validate` antes de enviar nome, loja, e-mail, senha e confirmação para `POST /auth/register/organizer`. O cadastro cria a loja no próprio backend e já retorna a sessão. Não chama `POST /stores` uma segunda vez. Convites são emitidos pelo administrador fora do navegador; nenhuma chave administrativa é adicionada ao site. O login usa `POST /auth/login`.

`auth-flow.js` mantém a validação do convite e a política de senha alinhada aos DTOs: pelo menos 10 caracteres, maiúscula ASCII, minúscula ASCII, número e símbolo. Nome e loja têm 2 a 120 caracteres após trim; e-mail é normalizado. A API continua sendo a autoridade para formato de e-mail, unicidade, validade e consumo do convite. Campos não sensíveis permanecem no formulário ao corrigir erro. Senhas e convites não são salvos no storage.

O JWT é mantido pelo provider no `sessionStorage` da aba. A página Minha conta sempre consulta `/me` pela restauração da sessão antes de exibir dados. Saída limpa o token e leva ao login; o servidor atual não oferece revogação/logout nem refresh. Respostas 401 e retorno pelo histórico são tratados sem reexibir sessão antiga. Erros de rede permitem tentar novamente. Em 429, o botão aguarda Retry-After ou 60 segundos; não há repetição automática do envio.

O acesso ao site pelo ChatGPT continua separado da autenticação Duelist Kingdom. As permissões de dados do backend continuam sendo verificadas pelo JWT e guards do servidor. As telas D1 já existentes mantêm seu controle de acesso pelo Sites; cadastro no backend não cria automaticamente membros no D1.

## Jogadores com Google

O código prepara `google.accounts.id.initialize` e `renderButton`, encaminha o ID token para `POST /auth/google` e mantém o mesmo provider. O backend cria o jogador no primeiro acesso. Não há cadastro de jogador por senha nesse backend.

Para ativar, configurar `GOOGLE_CLIENT_ID` nas variáveis nativas do site, com o mesmo Client ID Web do backend, e publicar uma nova versão. `/api/auth-config` expõe apenas esse identificador público após verificar a identidade do visitante. Sem configuração, a tela informa que o acesso Google ainda está indisponível e não carrega o SDK. Não usar um Client ID inventado ou o segredo OAuth no navegador.

Cadastrar a origem `https://duel-arena-tcg-hikari.rodrigohikarin.chatgpt.site` em Authorized JavaScript origins do cliente Web Google. Para desenvolvimento, incluir também a origem localhost utilizada. Referências oficiais: [configuração Google Identity Services](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) e [API JavaScript](https://developers.google.com/identity/gsi/web/reference/js-reference).

## Validação

`node --test tests/auth-flow.test.mjs tests/backend-provider.test.mjs` verifica o consumo dos contratos, normalização, política de senha, validade/concorrência de convites, preservação em conflito de e-mail, erros e restauração/limpeza de sessão. Testes usam respostas controladas; não criam contas no banco de produção. A interface deve ser conferida com o preview do site e o build oficial.
