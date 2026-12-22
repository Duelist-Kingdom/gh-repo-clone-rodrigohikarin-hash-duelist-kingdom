import test from 'node:test';
import assert from 'node:assert/strict';
import { finalPlacement } from '../lib/player-placement.mjs';
import { GAMES, nextSwissRound } from '../lib/swiss-core.mjs';
import { firstCutRound, nextCutRound, cutMatches } from '../lib/top-cut.mjs';
import { calendarFixture } from './helpers/calendar-fixture.mjs';

function swiss(game = 'pokemon') {
  const e = {
    id: 'places',
    name: 'Copa de teste',
    date: '2026-03-08',
    game,
    status: 'done',
    structure: 'swiss',
    rounds: 3,
    players: Array.from({ length: 4 }, (_, i) => ({
      id: 'p' + i,
      name: 'Pessoa ' + i,
      rankingId: 'P' + i,
    })),
    matches: [],
  };
  const pairs = [
    [
      [0, 1],
      [2, 3],
    ],
    [
      [0, 2],
      [1, 3],
    ],
    [
      [0, 3],
      [1, 2],
    ],
  ];
  pairs.forEach((round, r) =>
    round.forEach(([a, b], i) =>
      e.matches.push({
        round: r + 1,
        table: i + 1,
        a: 'p' + a,
        b: 'p' + b,
        result: 'a',
        gamesA: 2,
        gamesB: 0,
        gameDraws: 0,
      }),
    ),
  );
  return e;
}
function cut(game = 'pokemon') {
  const e = {
    ...swiss(game),
    status: 'live',
    structure: 'swiss-cut',
    capacity: 16,
    rounds: 4,
    roundMinutes: 50,
    players: Array.from({ length: 16 }, (_, i) => ({
      id: 'p' + i,
      name: 'Pessoa ' + i,
      rankingId: 'P' + i,
    })),
    matches: [],
    cutPlan: {
      profile: 'event',
      expectedPlayers: 16,
      size: 8,
      minutes: 60,
      finalMinutes: 60,
      reference: 'Regulamento fictício de teste',
    },
  };
  for (let r = 1; r <= e.rounds; r++) {
    const ms = nextSwissRound(e, () => 0.4);
    for (const m of ms)
      Object.assign(m, { result: 'a', gamesA: 2, gamesB: 0, gameDraws: 0 });
    e.matches.push(...ms);
  }
  e.cutSeeds = Array.from({ length: 8 }, (_, i) => 'p' + i);
  e.cutApproval = 'Organização fictícia';
  const shell = { ...e };
  delete shell.cutSeeds;
  e.matches.push(...firstCutRound(shell, e.cutSeeds));
  for (let r = 0; r < 3; r++) {
    const last = Math.max(...cutMatches(e).map((m) => m.round));
    cutMatches(e)
      .filter((m) => m.round === last)
      .forEach((m) =>
        Object.assign(m, {
          result: r === 2 ? 'b' : 'a',
          gamesA: r === 2 ? 0 : 2,
          gamesB: r === 2 ? 2 : 0,
          gameDraws: 0,
        }),
      );
    if (r < 2) e.matches.push(...nextCutRound(e));
  }
  e.status = 'done';
  return e;
}
test('Colocação: classificadores existentes dos oito jogos; faixas de empate e registros incompletos', () => {
  for (const game of Object.keys(GAMES)) {
    const e = swiss(game),
      before = structuredClone(e);
    assert.deepEqual(finalPlacement(e, 'p0'), { from: 1, to: 1, top4: true }, game);
    assert.deepEqual(finalPlacement(e, 'p3'), { from: 4, to: 4, top4: true }, game);
    assert.deepEqual(e, before);
  }
  const e = swiss();
  e.rounds = 1;
  e.players = Array.from({ length: 6 }, (_, i) => ({ id: 'p' + i, name: 'Pessoa ' + i }));
  e.matches = Array.from({ length: 3 }, (_, i) => ({
    round: 1,
    table: i + 1,
    a: 'p' + i * 2,
    b: 'p' + (i * 2 + 1),
    result: 'draw',
  }));
  assert.deepEqual(finalPlacement(e, 'p0'), { from: 1, to: 6, top4: false });
  const unknown = { from: null, to: null, top4: false };
  assert.deepEqual(finalPlacement({ ...swiss(), status: 'live' }, 'p0'), unknown);
  const missing = swiss();
  missing.matches.pop();
  assert.deepEqual(finalPlacement(missing, 'p0'), unknown);
  const duplicate = swiss();
  duplicate.matches.push({ ...duplicate.matches[0] });
  assert.deepEqual(finalPlacement(duplicate, 'p0'), unknown);
  const pending = swiss();
  pending.matches[0].inProgress = true;
  assert.deepEqual(finalPlacement(pending, 'p0'), unknown);
  assert.deepEqual(finalPlacement(swiss(), 'unknown'), unknown);
});
test('Colocação: campeão, finalista, semifinal, quartas, fora do corte e chave inconsistente', () => {
  for (const game of Object.keys(GAMES)) {
    const e = cut(game),
      before = structuredClone(e);
    assert.deepEqual(finalPlacement(e, 'p1'), { from: 1, to: 1, top4: true }, game);
    assert.deepEqual(finalPlacement(e, 'p0'), { from: 2, to: 2, top4: true }, game);
    assert.deepEqual(finalPlacement(e, 'p3'), { from: 3, to: 4, top4: true }, game);
    assert.deepEqual(finalPlacement(e, 'p7'), { from: 5, to: 8, top4: false }, game);
    const outsider = finalPlacement(e, 'p15');
    assert.ok(outsider.from >= 9 && outsider.to <= 16, game);
    assert.deepEqual(e, before);
    const wrong = structuredClone(e);
    cutMatches(wrong).at(-1).a = 'p15';
    assert.equal(finalPlacement(wrong, 'p1').from, null);
  }
});
test('API: resumo pessoal, correção de resultados, filtros e privacidade das colocações', async () => {
  const f = await calendarFixture();
  try {
    const e = cut(),
      rid =
        'DK-' +
        f.accounts.player.user.id
          .replace(/[^A-Za-z0-9]/g, '')
          .toUpperCase()
          .slice(0, 32);
    e.players.find((p) => p.id === 'p1').rankingId = rid;
    const put = f.sqlite.prepare(
      'INSERT INTO tournaments(owner_id,id,name,event_date,status,data,updated_at)VALUES(?,?,?,?,?,?,?)',
    );
    put.run('qa-a', e.id, e.name, e.date, e.status, JSON.stringify(e), e.date);
    const q = '/api/player-performance?from=2026-03&to=2026-03&game=pokemon';
    const get = async (actor = f.accounts.player) => {
      const r = await f.call(q, { actor });
      assert.equal(r.status, 200);
      return r.json();
    };
    let d = await get();
    assert.equal(d.totals.top4, 1);
    assert.equal(d.totals.bestPlacement.from, 1);
    assert.equal(d.events[0].placement.from, 1);
    assert.equal(d.totals.placementUnknown, 0);
    const other = await get(f.accounts.other);
    assert.equal(other.totals.top4, 0);
    assert.equal(other.totals.bestPlacement, null);
    assert.equal(other.events.length, 0);
    cutMatches(e).at(-1).result = 'a';
    f.sqlite
      .prepare('UPDATE tournaments SET data=?,revision=2 WHERE owner_id=? AND id=?')
      .run(JSON.stringify(e), 'qa-a', e.id);
    d = await get();
    assert.equal(d.totals.bestPlacement.from, 2);
    assert.equal(d.events[0].placement.from, 2);
    assert.equal(
      (
        await f.call(q.replace('game=pokemon', 'game=magic'), {
          actor: f.accounts.player,
        })
      ).status,
      200,
    );
    assert.equal((await f.call(q)).status, 401);
  } finally {
    f.sqlite.close();
  }
});
