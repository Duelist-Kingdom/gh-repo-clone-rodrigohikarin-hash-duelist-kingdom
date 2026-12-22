import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture } from './helpers/calendar-fixture.mjs';

async function fixture() {
  const f = await calendarFixture(),
    { sqlite, accounts } = f;
  const canonical =
    'DK-' +
    accounts.player.user.id
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 32);
  function event(
    scope,
    id,
    {
      date = '2026-12-10',
      rid = canonical,
      game = 'pokemon',
      status = 'done',
      matches,
      players,
    } = {},
  ) {
    const e = {
      id,
      name: 'Copa ' + id,
      date,
      status,
      game,
      format: 'Standard',
      players: players || [
        { id: 'p', name: 'Jogador', rankingId: rid },
        { id: 'q', name: 'Rival', rankingId: 'RIVAL' },
        { id: 'r', name: 'Nome privado sem confronto', rankingId: 'SECRET' },
      ],
      matches: matches || [{ round: 1, table: 1, a: 'p', b: 'q', result: 'a' }],
    };
    sqlite
      .prepare(
        'INSERT INTO tournaments(owner_id,id,name,event_date,status,data,updated_at) VALUES(?,?,?,?,?,?,?)',
      )
      .run(scope, id, e.name, date, status, JSON.stringify(e), date);
    return e;
  }
  const query = '/api/player-performance?from=2026-01&to=2026-12&game=pokemon';
  const get = (actor) => f.call(query, { actor: actor || accounts.player });
  const put = (body, actor = accounts.player, extra = {}) =>
    f.call('/api/player-performance', { actor, method: 'PUT', body, ...extra });
  return { ...f, event, canonical, query, get, put };
}
test('Desempenho: sessão real, identidade por escopo, placares, byes, corte e privacidade', async () => {
  const f = await fixture(),
    { sqlite, event, accounts, call, get, query } = f;
  event('qa-a', 'same', {
    matches: [
      { round: 1, table: 1, a: 'p', b: 'q', result: 'a' },
      { round: 1, table: 1, a: 'p', b: 'q', result: 'a' }, // duplicata legada não soma duas vezes
      { round: 2, table: 1, a: 'q', b: 'p', result: 'a' },
      { round: 3, table: 1, a: 'p', b: 'q', result: 'draw' },
      { round: 4, table: 1, a: 'p', b: 'q', result: 'double' },
      { round: 5, table: 1, a: 'p', b: null, result: 'bye' },
      { round: 6, table: 1, a: 'p', b: 'q', result: 'a', inProgress: true },
      { round: 7, table: 1, a: 'p', b: 'q', result: '' },
      { round: 8, table: 1, phase: 'cut', a: 'q', b: 'p', result: 'b' },
    ],
  });
  event('qa-b', 'same', { rid: 'LOCAL' });
  sqlite
    .prepare(
      'INSERT INTO avalon_player_links(store,ranking_id,user_id,linked_at)VALUES(?,?,?,?)',
    )
    .run('qa-b', 'LOCAL', accounts.player.user.id, '2026-12-01');
  event('qa-a', 'wrong-scope', { rid: 'LOCAL' });
  event('qa-a', 'old', { date: '2025-12-10' });
  event('qa-a', 'live', { status: 'live' });
  event('qa-a', 'game', { game: 'yugioh' });
  event('organizer:owner', 'independent');
  assert.equal((await call(query)).status, 401);
  assert.equal(
    (
      await call(query, {
        headers: { 'oai-authenticated-user-id': accounts.player.user.id },
      })
    ).status,
    401,
  );
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const d = await response.json();
  assert.equal(d.events.length, 3);
  assert.equal(d.totals.events, 3);
  assert.equal(d.totals.wins, 4);
  assert.equal(d.totals.losses, 1);
  assert.equal(d.totals.draws, 1);
  assert.equal(d.totals.doubleLosses, 1);
  assert.equal(d.totals.byes, 1);
  assert.equal(d.totals.pending, 2);
  assert.equal(d.totals.played, 7);
  assert.equal(d.totals.winRate, 57.1);
  assert.equal(d.events.find((e) => e.scope === 'qa-a').stats.swissPoints, 7);
  assert.ok(!JSON.stringify(d).includes('Nome privado sem confronto'));
  assert.ok(!JSON.stringify(d).includes('SECRET'));
  assert.equal((await (await get(accounts.other)).json()).events.length, 0);
  assert.equal(
    (await call(query + '&user=other', { actor: accounts.player })).status,
    400,
  );
  assert.equal(
    (await call(query.replace('2026-01', '2025-01'), { actor: accounts.player })).status,
    400,
  );
  sqlite.close();
});
test('Diário: vínculo confirmado, concorrência, correção oficial, proteção de escrita e persistência privada', async () => {
  const f = await fixture(),
    { sqlite, event, accounts, put, get, call } = f;
  event('qa-a', 'cup');
  event('qa-b', 'cup');
  const before = sqlite.prepare('SELECT * FROM tournaments ORDER BY owner_id').all();
  const body = {
    scope: 'qa-a',
    event: 'cup',
    revision: 0,
    eventRevision: 1,
    deck: '  Meu deck  ',
    goal: 'Jogar com calma',
    learning: 'Revisar decisões.',
  };
  assert.equal((await put(body, accounts.other)).status, 404);
  assert.equal(
    (await put(body, accounts.player, { requestOrigin: 'https://evil.invalid' })).status,
    403,
  );
  assert.equal((await put({ ...body, wins: 99 })).status, 400);
  assert.equal((await put({ ...body, learning: 'x'.repeat(1501) })).status, 400);
  const saved = await put(body);
  assert.equal(saved.status, 200);
  const n = (await saved.json()).note;
  assert.equal(n.revision, 1);
  assert.equal(n.deck, 'Meu deck');
  assert.equal((await put(body)).status, 409);
  let d = await (await get()).json();
  assert.equal(d.quality.withDeck, 1);
  assert.equal(d.decks[0].name, 'Meu deck');
  assert.equal(d.events.find((e) => e.scope === 'qa-b').note.revision, 0);
  sqlite.prepare("UPDATE tournaments SET revision=2 WHERE owner_id='qa-a'").run();
  d = await (await get()).json();
  assert.equal(d.quality.changed, 1);
  assert.equal((await put({ ...body, revision: 1 })).status, 409);
  assert.equal(
    (
      await put({
        ...body,
        revision: 1,
        eventRevision: 2,
        deck: '',
        goal: '',
        learning: '',
      })
    ).status,
    200,
  );
  d = await (await get()).json();
  assert.equal(d.quality.withDeck, 0);
  assert.equal(d.quality.changed, 0);
  // Troca de conta em outra aba não grava um diário sob outra sessão.
  assert.equal(
    (
      await call('/api/player-performance', {
        actor: accounts.other,
        method: 'PUT',
        body,
        headers: { 'x-avalon-account': accounts.player.user.id },
      })
    ).status,
    409,
  );
  const after = sqlite.prepare('SELECT * FROM tournaments ORDER BY owner_id').all();
  assert.deepEqual(
    after.map(({ revision, ...r }) => r),
    before.map(({ revision, ...r }) => r),
  );
  assert.equal(
    sqlite.prepare('SELECT count(*) AS n FROM player_tournament_notes').get().n,
    1,
  );
  sqlite.close();
});
test('Inscrição tem validade apenas no evento, vínculos ambíguos não misturam jogadores e nenhum dado é inventado', async () => {
  const f = await fixture(),
    { sqlite, event, accounts, canonical, get, put } = f;
  event('qa-a', 'registered', { rid: 'REG' });
  event('qa-a', 'not-registered', { rid: 'REG' });
  sqlite
    .prepare(
      "INSERT INTO registrations(store,event,user,ranking_id,name,status,created)VALUES(?,?,?,?,?,'confirmed',?)",
    )
    .run('qa-a', 'registered', accounts.player.user.id, 'REG', 'Jogador', '2026-12-01');
  event('qa-a', 'ambiguous', {
    players: [
      { id: 'p', name: 'A', rankingId: canonical },
      { id: 'p2', name: 'B', rankingId: 'LINK' },
      { id: 'q', name: 'Rival', rankingId: 'RIVAL' },
    ],
  });
  sqlite
    .prepare(
      'INSERT INTO avalon_player_links(store,ranking_id,user_id,linked_at)VALUES(?,?,?,?)',
    )
    .run('qa-a', 'LINK', accounts.player.user.id, '2026-12-01');
  const d = await (await get()).json();
  assert.equal(d.events.length, 1);
  assert.equal(d.events[0].id, 'registered');
  assert.equal(d.ambiguous, 1);
  assert.equal(
    (
      await put({
        scope: 'qa-a',
        event: 'ambiguous',
        revision: 0,
        eventRevision: 1,
        deck: 'X',
        goal: '',
        learning: '',
      })
    ).status,
    409,
  );
  sqlite.close();
});
