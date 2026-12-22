# Meu desempenho — área privada do jogador

Abra `/jogador#performance`, escolha jogo e até 12 meses. O painel usa torneios encerrados com participação vinculada ao ID imutável da conta Avalon, ao vínculo confirmado pela loja ou à inscrição do jogador naquele evento. Nomes não conferem acesso. Participações com mais de um cadastro vinculado no mesmo evento são separadas e exigem conferência pela organização.

Taxa de vitória: vitórias / partidas efetivamente disputadas, incluindo suíço e Top Cut. Byes e mesas pendentes não entram no denominador. Derrotas duplas contam como partida e derrota, identificadas separadamente. Pontos do suíço usam a função já existente `matchPoints`; não há mudança nas regras, nos rankings ou nos créditos.

## Colocação final, Top 4 e melhor resultado

`lib/player-placement.mjs` consulta os resultados sem gravar ou modificar o torneio. O suíço usa exatamente os classificadores existentes: `public/standings.js` para Yu-Gi-Oh! e `swissStandings` para os demais jogos, incluindo os desempates já homologados de Riftbound/Gundam. Um empate completo mantém a faixa de posições ocupada pelo grupo: a ordem alfabética não concede uma colocação individual.

Quando há Top Cut, a chave precisa estar concluída e passar em `validateCut`. O campeão fica em 1º e o finalista em 2º; eliminados na semifinal aparecem em 3º–4º e nas quartas em 5º–8º, sem inventar desempate entre eles. Participantes fora do corte seguem a classificação suíça, após os classificados. Dados ausentes, duplicados, mesas pendentes ou chave inconsistente mostram “Colocação não confirmada”. As estatísticas de partidas continuam disponíveis nesses casos, mas não se confirma uma colocação.

A API devolve `placement: {from,to,top4}` em cada evento. O resumo inclui `top4`, `bestPlacement` e `placementUnknown`. Top 4 conta uma participação somente se toda a faixa estiver entre 1º e 4º; por exemplo, um empate em 1º–6º não confirma Top 4. Melhor colocação é o menor início de faixa, desempatado pelo menor fim, sempre exibindo a faixa completa. Sem colocação confirmada, o resumo informa isso. Os cartões, a lista e os filtros de loja usam o mesmo conjunto de participações; correções oficiais são refletidas na próxima consulta.

Teste: `node --test tests/player-placement.test.mjs tests/player-performance.test.mjs`. Cobertura de oito jogos, fase suíça, empate atravessando o limite do Top 4, todas as fases do corte, eventos incompletos, correções e acesso privado. Não é necessária alteração no banco.

O diário guarda deck/arquétipo, objetivo e aprendizados por conta, escopo e torneio em D1 (`player_tournament_notes`). Campos são opcionais; deixá-los vazios e salvar limpa o conteúdo. Comparações por deck usam o nome informado pelo jogador e mostram o tamanho da amostra. O diário é privado, não acessível a lojistas ou organizadores por esta API. Os resultados continuam sob controle da organização e são consultados novamente a cada carregamento.

## Deck informado no pré-check-in

O calendário permite informar, atualizar ou deixar vazio o deck/arquétipo (até 100 caracteres). A API grava somente na linha da conta autenticada de `calendar_checkins`, com revisão para impedir sobrescrita por outra aba. Clientes antigos que enviam um pré-check-in sem o campo preservam o deck existente. O prazo de alteração é o mesmo prazo do pré-check-in. A confirmação de presença e a inclusão no torneio Windows continuam com seus contratos atuais: o deck privado não é transmitido na lista da organização nem na conexão Windows.

O anúncio deve ser ligado explicitamente ao torneio pela seleção “Torneio com os resultados” na edição do calendário. A API confere loja/organização, jogo e data; não infere o vínculo pelo nome, por datas iguais ou pelo ID de um anúncio. O vínculo pode ser feito depois que o torneio aparecer no site, inclusive após sincronização. Anúncios com deck informado preservam jogo, data, tipo e um vínculo já estabelecido. Outro anúncio não pode reutilizar o mesmo torneio nessa organização. Duplicações legadas ou concorrentes com mais de um pré-check-in candidato não elegem um deck arbitrário: o jogador recebe aviso no diário para confirmar o que usou.

Somente participações já autorizadas pelos vínculos de identidade existentes recebem o deck. Sem diário salvo, o cálculo usa o deck do pré-check-in ativo ligado ao mesmo torneio, mesma conta e mesmo escopo. Um diário salvo tem prioridade, inclusive quando seu deck está vazio (limpeza intencional). Cancelar o pré-check-in deixa de fornecer seu deck automaticamente; o diário já salvo é independente. A API expõe `deckSource` (`checkin`, `diary`, `none`) e `deckAmbiguous` na participação privada. Visitantes, outras contas, lista da organização e conexão Windows não recebem o deck privado. O navegador envia a identidade esperada para impedir que uma aba antiga salve na conta que substituiu a sessão.

A migração `0009_light_triathlon.sql` adiciona somente `deck` e `deck_revision`, com valores vazios/zero para registros antigos; não cria dados de exemplo nem altera placares. Os testes em `tests/checkin-decks.test.mjs` cobrem o percurso calendário → participação → estatísticas → correção no diário, duas lojas, organizador independente, concorrência, privacidade, validação e registros legados.

GET `/api/player-performance?from=AAAA-MM&to=AAAA-MM&game=pokemon`: sessão Avalon obrigatória; sem seleção de usuário ou ranking arbitrário; até 12 meses, 500 torneios e 10 MB de dados oficiais por consulta.

PUT `/api/player-performance`: `{scope,event,revision,eventRevision,deck,goal,learning}`. Mesmo origin, sessão e participação revalidadas no servidor; revisões evitam sobrescrever alterações concorrentes. `x-avalon-account` detecta troca de conta entre abas. Uma correção oficial posterior à anotação marca o diário para revisão. Nenhum nome, placar, carteira ou ranking oficial é alterado.

## Teste em ambiente local

Execute `node --test tests/player-performance.test.mjs`. As contas e torneios são fictícios em SQLite em memória. São cobertos isolamento por conta/loja/evento, cookies reais de autenticação, placares, empates, derrotas duplas, byes, Top Cut, duplicatas legadas, correções, validação, concorrência, mudança de conta e preservação de resultados oficiais.

No navegador, entre como jogador com um torneio encerrado vinculado; abra Meu desempenho, filtre o período, confira partidas e salve um diário. Recarregue para conferir persistência; entre com outra conta para confirmar a privacidade. Nenhum registro de teste deve ser criado na produção automaticamente.

## Evolução mensal e metas privadas (etapa 4)

O gráfico calcula vitórias / partidas disputadas em cada mês, somando as partidas antes de calcular a porcentagem. Meses sem partidas aparecem sem ponto e interrompem a linha; zero vitórias com partidas aparece como 0%. O período admite até 12 meses. Pontos podem receber foco pelo teclado e possuem descrição; “Ver números por mês” oferece a tabela equivalente.

As metas iniciais são 10 torneios no Top 4 e 60% de vitórias. “Ajustar minhas metas” permite salvar objetivos por conta e jogo (Top 4 de 1 a 1000; vitória de 1 a 100%). As barras seguem o jogo, as lojas e o período consultados; não são um contador vitalício. A barra para em 100%, sem reduzir o número real mostrado. A meta de vitória compara o valor exato, evitando declarar sucesso por arredondamento. Sem partidas, a meta não é atingida.

GET `/api/player-goals?game=pokemon` retorna as metas da sessão. Sem registro, devolve os padrões sem gravar. PUT `/api/player-goals` recebe `{game,top4Target,winRateTarget,revision}`, exige mesma origem, identidade esperada e revisão atual; outra aba com revisão antiga recebe 409. Não aceita selecionar outra conta. A migração `0010_jazzy_old_lace.sql` cria somente a tabela `player_performance_goals`, sem exemplos ou mudanças em resultados oficiais.

O tema padrão da área é floresta: fundo #0f1f17, cartões #16291d, verde #7bd88f e dourado #f2c14e. A escolha manual de tema claro é respeitada. Gráfico e metas passam para uma coluna em telas estreitas. A demonstração em `work/etapa4-demo` usa somente dados fictícios em memória, separados do site publicado.

Validação: `node --test tests/player-goals.test.mjs`, incluindo privacidade, concorrência, limites, meses vazios, porcentagens ponderadas e metas próximas do limite.

## Vínculo no espaço pessoal antigo

Em Minha conta, “Meu jogador no espaço pessoal” permite associar à própria conta um ID já presente nos torneios que essa mesma conta administra no espaço pessoal antigo. Não seleciona outra conta, loja ou organizador. A associação é única por conta, idempotente para o mesmo ID e não pode ser trocada por esta operação. Os vínculos das lojas mantêm o fluxo de código existente.

GET `/api/player-identity?personal=1` lista somente os jogadores dos torneios cujo proprietário é a conta autenticada. POST `/api/player-identity` com `{action:"link-personal",rankingId}` valida origem, sessão, identidade esperada e existência do cadastro nesse espaço. A tabela `player_personal_links` é consultada apenas quando proprietário do torneio e conta são iguais. Não altera inscrições, resultados, créditos ou IDs. A migração 0011 cria somente essa tabela, sem preencher exemplos.

Teste: `node --test tests/personal-player-link.test.mjs`. Cobre isolamento por conta e escopo, validação, repetição, bloqueio de troca, persistência do diário e preservação dos torneios.
