import { GAMES } from './swiss-core.mjs';
const json = (data, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export async function playerGoals(db, req) {
  const user = req.headers.get('oai-authenticated-user-id');
  if (!user) return json({ error: 'Entre com sua conta Avalon.' }, 401);
  const url = new URL(req.url);
  try {
    if (req.method === 'GET') {
      const game = url.searchParams.get('game');
      if (
        !Object.hasOwn(GAMES, game) ||
        [...url.searchParams.keys()].some((k) => k !== 'game')
      )
        return json({ error: 'Selecione um jogo válido.' }, 400);
      const row = await db
        .prepare(
          'SELECT top4_target,win_rate_target,revision FROM player_performance_goals WHERE user_id=? AND game=?',
        )
        .bind(user, game)
        .first();
      return json({
        accountId: user,
        game,
        top4Target: row?.top4_target ?? 10,
        winRateTarget: row?.win_rate_target ?? 60,
        revision: row?.revision ?? 0,
      });
    }
    if (req.method !== 'PUT') return json({ error: 'Método não permitido.' }, 405);
    if (req.headers.get('origin') !== url.origin)
      return json({ error: 'Origem inválida.' }, 403);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 1000)
      return json({ error: 'Dados grandes demais.' }, 413);
    let b;
    try {
      b = JSON.parse(raw);
    } catch {
      return json({ error: 'Dados inválidos.' }, 400);
    }
    if (
      !b ||
      Array.isArray(b) ||
      typeof b !== 'object' ||
      Object.keys(b).some(
        (k) => !['game', 'top4Target', 'winRateTarget', 'revision'].includes(k),
      ) ||
      !Object.hasOwn(GAMES, b.game) ||
      !Number.isSafeInteger(b.top4Target) ||
      b.top4Target < 1 ||
      b.top4Target > 1000 ||
      !Number.isInteger(b.winRateTarget) ||
      b.winRateTarget < 1 ||
      b.winRateTarget > 100 ||
      !Number.isSafeInteger(b.revision) ||
      b.revision < 0
    )
      return json(
        {
          error:
            'Use de 1 a 1.000 torneios no Top 4 e de 1% a 100% de vitórias, em números inteiros.',
        },
        400,
      );
    const row = await db
      .prepare(
        `INSERT INTO player_performance_goals(user_id,game,top4_target,win_rate_target,revision)
      SELECT ?,?,?,?,1 WHERE ?=0 OR EXISTS(SELECT 1 FROM player_performance_goals WHERE user_id=? AND game=? AND revision=?)
      ON CONFLICT(user_id,game) DO UPDATE SET top4_target=excluded.top4_target,win_rate_target=excluded.win_rate_target,revision=player_performance_goals.revision+1
      WHERE player_performance_goals.revision=? RETURNING revision`,
      )
      .bind(
        user,
        b.game,
        b.top4Target,
        b.winRateTarget,
        b.revision,
        user,
        b.game,
        b.revision,
        b.revision,
      )
      .first();
    if (!row)
      return json(
        {
          error:
            'Suas metas mudaram em outra aba. Consulte o desempenho novamente antes de salvar.',
        },
        409,
      );
    return json({
      accountId: user,
      game: b.game,
      top4Target: b.top4Target,
      winRateTarget: b.winRateTarget,
      revision: row.revision,
    });
  } catch {
    return json({ error: 'Não foi possível carregar ou salvar suas metas.' }, 500);
  }
}
