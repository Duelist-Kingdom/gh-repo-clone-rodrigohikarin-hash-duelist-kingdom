# Entrega do código-fonte Avalon

Verificação realizada em 13/12/2026. Destinatário indicado: **NahanTrindade**.

## Resultado e publicação

Foram localizados e preparados o código Windows **2.19.0**, o Windows atual **2.24.0**, o site e o painel Avalon Cloud. Os projetos estão separados, com branch local `source/completo`, exemplos de ambiente sem valores e histórico Git preservado quando existente.

**O envio à organização Duelist-Kingdom e a abertura do PR ainda não ocorreram.** A conexão GitHub atual não lista participação nessa organização nem seus repositórios. O repositório `Duelist-Kingdom/duelist-kingdom-desktop-app` retorna 404. Não é possível distinguir, só por esse erro, um repositório privado sem acesso de um endereço inexistente. Não foi criado um substituto em outra conta.

O envio anterior do site e Windows 2.24 permanece disponível no [repositório pessoal do proprietário](https://github.com/rodrigohikarin-hash/duelist-kingdom/commit/aef25a58d113b575f734ade68aaa4efad680415f). Ele não substitui a entrega à organização solicitada.

## Inventário solicitado

| Item | Status | Local da entrega / observação |
|---|---|---|
| Interface C# 2.19.0 | Encontrado | `duelist-kingdom-desktop-app/src/`: 13 arquivos C# na raiz, incluindo `Program.cs`, `MainForm.cs`, `BackendClient.cs` e os recursos gráficos |
| Interface C# 2.24.0 | Encontrado | `duelist-kingdom-desktop-app/versions/2.24/`: 22 arquivos C# na raiz, incluindo conta online, perfil, histórico, área web do jogador e aparência Gemini |
| Solução `.sln` / projeto `.csproj` | Não encontrado nos projetos originais | O build original compila os `.cs` diretamente com `csc.exe`; não usa projeto Visual Studio |
| `.resx`, `.Designer.cs`, `App.config` | Não encontrado nesses fontes | A interface é montada em código C# e usa imagens/ícones distribuídos com o aplicativo |
| Desinstalador | Encontrado | `Uninstall.cs`, em cada versão; compilado por `package.ps1` |
| Instalador | Encontrado | `Setup.cs`, em cada versão; compilação C# com o ZIP do aplicativo como recurso. Não é Inno Setup, NSIS ou WiX |
| `build.ps1` e `package.ps1` | Encontrado e executado | Presentes nas duas versões; geraram aplicativo, instalador, portátil e ZIP de fontes |
| Testes, scripts, exemplos, overrides | Encontrado | Diretórios de cada versão, incluindo os testes de importação e sincronização |
| Origem web das regras | Encontrado | `duelist-kingdom-web/`; `lib/` e `scripts/sync-core.mjs`. Histórico original de 43 commits preservado antes do commit de entrega |
| Painel `avalon-cloud` | Encontrado | `avalon-cloud/`, versão 1.1.0; Next.js, Clerk, Turso e `GET/PUT /api/sync` |
| Histórico Git original do cloud e C# | Não existe como `.git` próprio nas pastas localizadas | Desktop preserva os 2 commits do repositório de distribuição e acrescenta os fontes. Cloud recebe um primeiro commit de entrega |
| Administrador da organização Duelist-Kingdom | Não confirmado | A conexão GitHub atual não tem acesso; não foi possível verificar os membros |
| Vercel | Encontrado | Equipe `Avalon` / `avalon-e1e8`, proprietário confirmado Rodrigo, conta GitHub `rodrigohikarin-hash` |
| Projeto Vercel | Encontrado | `avalon-tournament-store-manager`; domínio cadastrado `avalon-tournament-store-manager.vercel.app` |
| Clerk | Integração encontrada | Integração na equipe Vercel e nomes das chaves no projeto; proprietário interno da organização Clerk e convites não foram verificados |
| Turso | Não encontrado na configuração acessível | Não há `TURSO_DATABASE_URL` nem `TURSO_AUTH_TOKEN` cadastrados no projeto Vercel. Isso não prova que inexista uma conta separada |
| Google OAuth | Projeto identificado em trabalho anterior | `avalon-login-517511`, cliente Web `Avalon Site`; IAM e transferência de acesso não foram revalidados nesta entrega |

As buscas abrangeram as pastas de projetos em Documents/Codex, Documents/GitHub, Desktop, Downloads e OneDrive local. Não foi encontrado outro projeto C# nessas pastas. A unidade D: foi inventariada apenas na raiz. GitLab e armazenamento remoto do Google Drive não estão conectados; não foram pesquisados. Não foi feita uma busca indiscriminada em arquivos pessoais ou nos jogos instalados.

## Versão 2.19 versus 2.24

A versão original 2.19 foi localizada em `Documents/Codex/2026-11-03/c/avalon-windows-native`. `package.json`, o texto da interface e o instalador identificam **2.19.0**. O EXE de distribuição antigo tem metadados Windows `0.0.0.0`; esses metadados não permitem concluir sozinho a versão comercial. Não foi alegada reprodução byte a byte do binário antigo.

A versão 2.24 vem da pasta de desenvolvimento mais recente. As duas versões foram entregues separadamente; a 2.19 não foi apresentada como se já tivesse os recursos posteriores.

## Verificações executadas

| Verificação | Resultado |
|---|---|
| Compilação C# Windows 2.19 | Aprovada: `npm run build`, .NET Framework, x64 |
| Compilação C# Windows 2.24 | Aprovada: `npm run build`, incluindo WebView2 x64 |
| Abrir interface Windows 2.19 e 2.24 | Aprovado pelo `--self-test`, renderização das telas, oito jogos e backend local; bancos fictícios separados |
| Testes Windows 2.19 | **15 aprovados**, nenhum erro |
| Testes Windows 2.24 | **17 aprovados**, nenhum erro |
| Instalador / desinstalador / portátil | `package.ps1` executado nas duas versões; compilação e empacotamento aprovados. O instalador não foi executado sobre o programa real |
| Testes do site | **55 aprovados**, nenhum erro |
| Build do site | Aprovado no checkout publicado de origem, sem nova publicação |
| Testes do cloud | **5 aprovados**, incluindo integração com o desktop em banco isolado |
| Build do cloud | Aprovado na cópia de entrega, sem credenciais de produção e sem publicar |
| Visual Studio | Não instalado nesta máquina. Não foi alegada abertura de solução; os fontes originais não têm `.sln`/`.csproj` |
| Segredos e dados privados | Verificação dos arquivos e dos objetos históricos Git, com resultado em `AUDITORIA-SEGURANCA.json`; exemplos de ambiente sem valores |

O teste automatizado de interface é evidência de abertura/renderização, não uma homologação manual de todos os menus. As capturas foram feitas com dados fictícios. Login Google real, login Clerk real e sincronização com Turso em produção não foram homologados nesta entrega.

## Como compilar o Windows e gerar o instalador

Pré-requisitos: Windows x64, Node.js 24 e .NET Framework 4.8. A versão 2.24 também utiliza Microsoft Edge WebView2 Runtime. Os componentes do SDK necessários à compilação x64 acompanham `versions/2.24/vendor/`, com suas licenças.

Coloque os repositórios desktop e cloud lado a lado, com os nomes desta entrega. Isso permite executar os testes de integração.

```powershell
cd duelist-kingdom-desktop-app/src
npm run build
npm test
powershell -NoProfile -ExecutionPolicy Bypass -File package.ps1
```

O aplicativo fica em `src/build/Avalon Tournament Store Manager/`. O pacote 2.19 fica em `duelist-kingdom-desktop-app/outputs/Avalon-Windows/`.

Para a versão atual:

```powershell
cd duelist-kingdom-desktop-app/versions/2.24
npm run build
npm test
powershell -NoProfile -ExecutionPolicy Bypass -File package.ps1
```

O pacote 2.24 fica em `duelist-kingdom-desktop-app/artefatos/2.24/`. Esse destino foi tornado relativo na cópia de entrega, removendo a dependência do caminho pessoal da máquina original.

Para testar a abertura sem usar o banco verdadeiro, crie uma pasta temporária, copie `examples/torneio-completo.tdf` para ela e execute o EXE com `--self-test` seguido do caminho dessa pasta. O teste grava banco fictício e capturas somente nessa pasta.

## Como executar o site e o cloud

Site: na pasta `duelist-kingdom-web`, execute `npm ci`, `npm test` e `npm run build`. A publicação atual utiliza Sites/Cloudflare, com D1 `DB` e R2 `BUCKET`; não basta publicar uma pasta estática na Vercel. O histórico Git foi preservado, incluindo a origem antiga das regras.

Cloud: na pasta `avalon-cloud`, execute `npm ci`, `npm test` e `npm run build`. Antes dos testes integrados, faça o build de `duelist-kingdom-desktop-app/src`. Configure Clerk e Turso no servidor para uso real. O build aprovado não significa que o banco Turso ou o login Clerk em produção estejam funcionando.

O script `sync:core` do site sincroniza `lib/` com as cópias do navegador em `public/`. O `build.ps1` do desktop tem uma cópia própria das regras e aplica `overrides/`; os arquivos necessários já acompanham esta entrega. Se houver um projeto web chamado `duel-arena` ao lado do código nativo, o script original pode copiar regras dele. Não misture versões sem testar.

## Variáveis de ambiente — somente nomes

Cada projeto tem `.env.example` com valores vazios. Os exemplos não ativam os serviços sozinhos.

- Windows 2.19 e 2.24: não exigem variáveis de ambiente para o funcionamento local; URL/chave de sincronização e chave Gemini são configuradas pelo aplicativo e não foram copiadas.
- Site: `AVALON_AUTH_SECRET`, `AVALON_AUTH_URL`, `AVALON_GOOGLE_CLIENT_ID`, `AVALON_GOOGLE_CLIENT_SECRET`, além dos nomes auxiliares identificados em `.env.example`. O provider legado pode usar `GOOGLE_CLIENT_ID`, separado do OAuth próprio Avalon.
- Cloud: `AVALON_ADMIN_EMAIL`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `TURSO_AUTH_TOKEN`, `TURSO_DATABASE_URL`.

Nunca disponibilize `CLERK_SECRET_KEY`, `AVALON_AUTH_SECRET`, `AVALON_GOOGLE_CLIENT_SECRET`, token Turso ou chave `av_...` em código cliente. Configure o e-mail de administração apenas para a pessoa autorizada.

## Ajustes feitos somente para a entrega

1. Fontes Windows organizados em `src/` (2.19) e `versions/2.24/`.
2. `.gitignore` ampliado para excluir artefatos, ambientes privados e bancos SQLite.
3. Destino de empacotamento 2.24 convertido para caminho relativo.
4. Imports dos testes de sincronização ajustados à nova posição das pastas; comando de testes do cloud apontado ao desktop entregue.
5. `.env.example` criado/regenerado com nomes e valores vazios.

Nenhuma reconstrução ou descompilação do C# foi necessária. Não foram modificados o aplicativo instalado nem o banco de dados real.

## Pendências para concluir a entrega externa

1. Um administrador precisa liberar o acesso da conexão GitHub à organização Duelist-Kingdom, ou o destinatário precisa importar os bundles com sua própria conta autorizada.
2. Enviar `source/completo` ao repositório desktop e abrir o PR. Os repositórios separados de web e cloud só devem ser criados/importados após confirmar o acesso e os nomes disponíveis.
3. Enviar os convites de acesso ao destinatário. Nenhum convite foi enviado: as ferramentas conectadas permitem consultar a equipe Vercel, mas não oferecem criação de convite; GitHub da organização, Clerk, Turso e Google IAM continuam sem acesso de administração disponível nesta execução.

Consulte `IMPORTAR-E-PUBLICAR.md` e `ACESSOS-PENDENTES.md` para o procedimento. A entrega local está pronta; estas pendências impedem declarar a publicação e a transferência de acesso concluídas.
