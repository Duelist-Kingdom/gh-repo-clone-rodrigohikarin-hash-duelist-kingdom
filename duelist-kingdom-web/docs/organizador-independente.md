# Organizador independente

A área `/organizador-independente` exige uma conta Avalon e permite organizar torneios e calcular ranking mensal, sem cadastrar uma loja ou ingressar em uma equipe. O acesso fica disponível em Início e Minha conta.

Os torneios usam o escopo `organizer:<UUID da sessão>` na tabela existente `tournaments`. Esse escopo é calculado no servidor. Não é um registro em `stores` e não concede papéis em `store_members`. O espaço pessoal antigo e as lojas mantêm seus próprios torneios.

APIs autenticadas:

- `GET /api/organizer/context`: identidade e permissões do espaço independente.
- `GET/PUT /api/organizer/events`: consulta e salva torneios, com as mesmas regras e revisões da gestão existente.
- `GET /api/organizer/ranking?month=AAAA-MM&game=JOGO`: ranking calculado pelos resultados de torneios encerrados.

As APIs recusam seleção de loja por query ou cabeçalho. A área não tem carteiras, créditos, lançamentos de fidelidade, estoque ou assinatura. Caminhos financeiros no namespace `/api/organizer/` retornam 403. As APIs comerciais das lojas continuam exigindo seus vínculos próprios; entrar nesta área não concede nenhum vínculo. Os pontos do ranking são resultados esportivos, sem conversão para créditos.

O navegador mantém preferências e filas de sincronização próprias por conta e espaço. Escolher o organizador independente não apaga a loja anteriormente selecionada nem reutiliza sua fila de alterações.

`tests/organizer.test.mjs` verifica a autenticação real, dois organizadores isolados, coexistência com os torneios antigos, conflitos de revisão, ranking, origem das escritas e ausência de alterações nas tabelas financeiras.
