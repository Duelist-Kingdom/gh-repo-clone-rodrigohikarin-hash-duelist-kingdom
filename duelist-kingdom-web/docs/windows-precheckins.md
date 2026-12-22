# Pré-check-ins de lojas no Avalon Windows 2.27

No Windows, selecione a loja local e abra **Website e sincronização > Pré-check-ins do calendário Avalon**. Clique em **Conectar ao site**, autorize a loja pelo navegador com a conta Avalon (senha ou Google) e volte para **Verificar autorização**. A conta precisa ser proprietária ou da equipe de gestão da loja.

O programa recebe anúncios e pré-check-ins da loja autorizada, por mês. A atualização é manual pelo botão **Atualizar**. Selecione quem compareceu e use **Confirmar presença**; a confirmação fica salva no site e também aparece na lista de pré-check-ins da organização. Depois selecione os confirmados, escolha um torneio local do mesmo jogo e data, ainda não iniciado, e use **Incluir no torneio**. A janela mostra loja local, loja do site e quantidade de novos/já existentes antes da inclusão.

A inclusão cria backup SQLite, valida capacidade e regras existentes e grava todo o lote em uma transação. Usa a conta Avalon e seus IDs de ranking vinculados; não agrupa nomes iguais. IDs ambíguos bloqueiam o lote. A primeira inclusão vincula a loja local à loja do site e o anúncio ao torneio local. Repetir a inclusão reconhece os jogadores existentes. Cancelamentos posteriores no site não removem automaticamente participantes já incluídos no torneio local.

## Conexão e limites

- Aprovação pelo navegador; o Windows não recebe senha, cookies ou tokens Google.
- Chave aleatória protegida pelo usuário Windows com DPAPI. O servidor guarda somente seu hash.
- Solicitação pendente por 10 minutos; conexão autorizada por até 30 dias.
- Escopo: ler anúncios/pré-check-ins e confirmar presença de uma única loja. Sem estoque, créditos, finanças ou edição de torneios pelo servidor.
- Cada consulta/confirmação verifica novamente a permissão atual do responsável. A revogação no site ou a remoção da função de gestão bloqueia o acesso.
- Revogue em **Minha conta > Computadores autorizados** ou pelo botão **Desconectar** do aplicativo.
- Organizadores independentes continuam exclusivos do site. Este recurso Windows trabalha com eventos de lojas.

## Rotas

| Rota                                           | Acesso                                                                                                                             |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/desktop/device/start`               | Cria solicitação pendente. Recebe `deviceName`, devolve `id`, chave secreta e URL de aprovação sem a chave.                        |
| `GET /api/desktop/connections?id=...`          | Sessão Avalon: solicitação pendente, lojas administradas e conexões da própria conta.                                              |
| `POST /api/desktop/connections`                | Sessão Avalon: `{action:"approve",id,store}` ou `{action:"revoke",id}`. Origem obrigatória.                                        |
| `POST /api/desktop/device/poll`                | Chave `Authorization: Bearer ...`: estado da conexão, loja e validade.                                                             |
| `GET /api/desktop/device/events?month=AAAA-MM` | Chave limitada: anúncios e pré-check-ins ativos apenas da loja autorizada. Sem e-mails.                                            |
| `POST /api/desktop/device/confirm`             | Chave limitada: `{event,accounts:[...]}`. Confirma até 100 contas ativas do anúncio publicado, sem repetir o registro de presença. |
| `POST /api/desktop/device/revoke`              | Chave da própria conexão: revogação.                                                                                               |

Migrações aditivas: `0006_futuristic_rockslide.sql` (conexões) e `0007_round_namorita.sql` (confirmação de presença). A versão anterior dos dados é preservada. O banco local usa `0003_calendar_sync.sql` para vínculos e registros de importação.

Validação: 58 testes no site, 18 no backend local, autotestes Windows e teste integrado do cliente C# real contra a API Avalon em ambiente isolado. O teste cobre autorização por loja, proteção DPAPI, confirmação, inclusão no SQLite, repetição sem duplicidade e revogação. Nenhum jogador fictício foi criado em produção.
