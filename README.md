# Avalon — código-fonte completo

Projetos reunidos neste repositório por indicação do proprietário.

| Projeto | Código | Validação |
|---|---|---|
| Windows original 2.19.0 | [src](duelist-kingdom-desktop-app/src/) | Build, interface, instalador e 15 testes aprovados |
| Windows atual 2.24.0 | [versão 2.24](duelist-kingdom-desktop-app/versions/2.24/) | Build, interface, instalador e 17 testes aprovados |
| Site Avalon | [site](duelist-kingdom-web/) | Build e 55 testes aprovados |
| Avalon Cloud 1.1.0 | [cloud](avalon-cloud/) | Build e 5 testes aprovados |

## Compilar e testar

Mantenha as pastas como estão: os testes de sincronização referenciam os projetos vizinhos. No Windows x64, use Node.js 24 e .NET Framework 4.8; a versão 2.24 também utiliza WebView2 Runtime.

```powershell
cd duelist-kingdom-desktop-app/src
npm run build
npm test
powershell -NoProfile -ExecutionPolicy Bypass -File package.ps1
```

Para 2.24, use `duelist-kingdom-desktop-app/versions/2.24`. Para o site ou cloud, entre na pasta correspondente, execute `npm ci`, `npm test` e `npm run build`. Compile o Windows 2.19 antes dos testes integrados do cloud. Os fontes originais C# usam `csc.exe` por `build.ps1`, sem `.sln` ou `.csproj`. O Visual Studio não foi usado na validação.

## Histórico original

O código está visível nas pastas acima. Para preservar também os históricos Git independentes, os bundles verificados acompanham [historico/](historico/), divididos em partes para transferência. Cada parte e cada bundle completo têm SHA-256 no manifesto.

```powershell
node historico/restaurar.mjs
git clone -b source/completo historico/restaurados/duelist-kingdom-web.bundle web-com-historico
```

Há 3 commits no bundle desktop (2 originais e a entrega), 44 no site (43 originais e a entrega) e 1 no cloud (não havia `.git` próprio no projeto localizado). Estes históricos não são apresentados como commits originais deste repositório agregador.

## Configuração e limites

Os arquivos `.env.example` têm somente nomes e valores vazios. Credenciais de produção, banco real de jogadores e perfis de navegador não foram incluídos. Os binários antigos de distribuição existem apenas dentro do histórico desktop preservado; os fontes ativos ficam nas pastas indicadas.

O site usa conta própria Avalon com vínculo Google. A conta remota do programa e o painel Clerk/Turso são fluxos distintos. O projeto Vercel acessível possui configuração Clerk, mas as variáveis Turso estavam ausentes na verificação. Login Google real, Clerk real e sincronização Turso em produção ainda precisam de homologação. Publicar os fontes não configura os serviços nem instala o programa na máquina.

Veja o [relatório técnico](docs/ENTREGA-ORIGINAL-13-12-2026.md), [verificações](docs/VERIFICACOES.json) e [auditoria de segurança](docs/AUDITORIA-SEGURANCA.json). O relatório original registra o estado anterior ao acesso a este repositório; as instruções antigas para criar outros repositórios são substituídas por esta organização em pastas. Nenhum convite a serviços é enviado por este commit.
