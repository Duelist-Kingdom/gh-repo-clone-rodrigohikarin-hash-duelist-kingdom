import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { createAvalonAuth } from '../lib/avalon-auth.mjs';
import { avalonApi } from '../lib/avalon-api.mjs';
import { localD1 } from '../scripts/local-d1.mjs';

test('Organizador independente: sessão, torneios/ranking isolados e nenhuma geração de créditos', async () => {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync(new URL('../drizzle/', import.meta.url))
    .filter((f) => f.endsWith('.sql'))
    .sort())
    sqlite.exec(
      fs
        .readFileSync(new URL('../drizzle/' + file, import.meta.url), 'utf8')
        .replaceAll('--> statement-breakpoint', ''),
    );
  const origin = 'http://127.0.0.1:5173';
  const auth = createAvalonAuth(sqlite, {
    secret: 'LOCAL_TEST_ONLY_independent_organizer_0123456789',
    baseURL: origin,
    local: true,
  });
  const context = { db: localD1(sqlite), auth };
  const call = (
    path,
    { cookie = '', method = 'GET', body, headers = {}, requestOrigin = origin } = {},
  ) =>
    avalonApi(
      context,
      new Request(origin + path, {
        method,
        headers: {
          origin: requestOrigin,
          'content-type': 'application/json',
          'cf-connecting-ip': '192.0.2.88',
          ...(cookie ? { cookie } : {}),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
  const accounts = [];
  for (const name of ['one', 'two']) {
    const response = await call('/api/avalon-auth/sign-up/email', {
      method: 'POST',
      body: {
        name: 'Organizador ' + name,
        email: name + '@organizer.test',
        password: 'LocalOrganizer!2026',
      },
    });
    assert.equal(response.status, 200);
    const { user } = await response.json();
    accounts.push({ user, cookie: response.headers.get('set-cookie').split(';')[0] });
  }
  const [a, b] = accounts;
  const event = {
    id: 'independent-event',
    game: 'yugioh',
    name: 'Torneio independente',
    date: '2026-12-16',
    time: '14:00',
    location: 'Espaço de teste',
    capacity: 4,
    rounds: 1,
    roundMinutes: 50,
    format: 'Advanced',
    status: 'done',
    players: [
      { id: 'a', name: 'Ana', rankingId: 'ANA' },
      { id: 'b', name: 'Bia', rankingId: 'BIA' },
    ],
    matches: [{ round: 1, table: 1, a: 'a', b: 'b', result: 'a' }],
  };
  assert.equal((await call('/api/organizer/events')).status, 401);
  assert.equal(
    (
      await call('/api/organizer/context', {
        headers: { 'oai-authenticated-user-id': a.user.id },
      })
    ).status,
    401,
  );
  let response = await call('/api/organizer/context', { cookie: a.cookie });
  const profile = await response.json();
  assert.equal(profile.accountId, a.user.id);
  assert.equal(profile.role, 'organizer');
  assert.equal(profile.store, null);
  assert.equal(profile.capabilities.ranking, true);
  assert.equal(profile.capabilities.credits, false);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM stores').get().n, 0);
  assert.equal(sqlite.prepare('SELECT count(*) AS n FROM store_members').get().n, 0);
  // The old personal workspace is not silently migrated or combined.
  assert.equal(
    (
      await call('/api/events', {
        cookie: a.cookie,
        method: 'PUT',
        body: { event: { ...event, id: 'legacy' }, revision: 0 },
      })
    ).status,
    200,
  );
  assert.equal(
    (await (await call('/api/organizer/events', { cookie: a.cookie })).json()).events
      .length,
    0,
  );
  response = await call('/api/organizer/events', {
    cookie: a.cookie,
    method: 'PUT',
    body: { event, revision: 0 },
  });
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal((await response.json()).revision, 1);
  const saved = sqlite
    .prepare('SELECT owner_id FROM tournaments WHERE id=?')
    .get(event.id);
  assert.equal(saved.owner_id, 'organizer:' + a.user.id);
  assert.equal(
    (await (await call('/api/organizer/events', { cookie: a.cookie })).json()).events[0]
      .event.id,
    event.id,
  );
  assert.equal(
    (
      await (
        await call(
          '/api/organizer/events?user=' + a.user.id + '&scope=organizer:' + a.user.id,
          { cookie: b.cookie, headers: { 'oai-authenticated-user-id': a.user.id } },
        )
      ).json()
    ).events.length,
    0,
  );
  assert.equal(
    (
      await call('/api/organizer/events', {
        cookie: b.cookie,
        method: 'PUT',
        body: { event, revision: 1 },
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call('/api/organizer/events', {
        cookie: a.cookie,
        method: 'PUT',
        body: { event, revision: 0 },
      })
    ).status,
    409,
  );
  response = await call('/api/organizer/ranking?month=2026-12&game=yugioh', {
    cookie: a.cookie,
  });
  const ranking = await response.json();
  assert.equal(ranking.eventCount, 1);
  assert.equal(ranking.standings[0].rankingId, 'ANA');
  assert.equal(ranking.standings[0].points, 3);
  assert.equal(
    (
      await (
        await call('/api/organizer/ranking?month=2026-12&game=yugioh', {
          cookie: b.cookie,
        })
      ).json()
    ).eventCount,
    0,
  );
  assert.equal(
    (
      await call('/api/organizer/events', {
        cookie: a.cookie,
        method: 'PUT',
        requestOrigin: 'https://other.test',
        body: { event, revision: 1 },
      })
    ).status,
    403,
  );
  assert.equal(
    (await call('/api/organizer/ranking?month=2026-13&game=yugioh', { cookie: a.cookie }))
      .status,
    400,
  );
  assert.equal(
    (
      await call('/api/organizer/events', {
        cookie: a.cookie,
        headers: { 'x-avalon-account': b.user.id },
      })
    ).status,
    409,
  );
  const financeTables = [
    'stores',
    'store_members',
    'shop_wallets',
    'shop_movements',
    'loyalty_ledger',
  ];
  const snapshot = () =>
    financeTables.map((table) => sqlite.prepare('SELECT * FROM ' + table).all());
  const before = snapshot();
  for (const endpoint of ['credits', 'wallets', 'shop', 'league', 'ledger'])
    for (const method of ['GET', 'POST', 'PUT', 'DELETE'])
      assert.equal(
        (
          await call('/api/organizer/' + endpoint, {
            cookie: a.cookie,
            method,
            ...(method === 'GET' ? {} : { body: { action: 'adjust', amount: 1000 } }),
          })
        ).status,
        403,
      );
  for (const store of ['fake-store', a.user.id, 'organizer:' + a.user.id]) {
    assert.equal(
      (
        await call('/api/organizer/events?store=' + encodeURIComponent(store), {
          cookie: a.cookie,
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/api/organizer/events', {
          cookie: a.cookie,
          headers: { 'X-Kingdom-Store': store },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await call('/api/shop?store=' + encodeURIComponent(store), {
          cookie: a.cookie,
          method: 'POST',
          body: { action: 'wallet-create', name: 'Não criar' },
        })
      ).status,
      403,
    );
  }
  assert.deepEqual(snapshot(), before);
  assert.equal(
    sqlite
      .prepare('SELECT count(*) AS n FROM tournaments WHERE owner_id=?')
      .get(a.user.id).n,
    1,
  );
  sqlite.close();
});
