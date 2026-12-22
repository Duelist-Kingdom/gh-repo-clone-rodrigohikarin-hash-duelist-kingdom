import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture } from './helpers/calendar-fixture.mjs';
test('Windows: autorização por loja, chave limitada, presença idempotente e revogação', async () => {
  const {
    sqlite,
    call,
    accounts: { owner, other, player },
  } = await calendarFixture();
  const base = '/api/desktop/device/';
  const start = await call(base + 'start', {
    method: 'POST',
    body: { deviceName: 'Computador de teste' },
  });
  assert.equal(start.status, 200);
  const pair = await start.json();
  assert.ok(pair.approvalUrl.endsWith(pair.id));
  assert.ok(!pair.approvalUrl.includes(pair.token));
  assert.ok(
    !sqlite
      .prepare('SELECT token_hash FROM desktop_connections')
      .get()
      .token_hash.includes(pair.token),
  );
  const device = (path, body) =>
    call(base + path, {
      method: body ? 'POST' : 'GET',
      body,
      headers: { authorization: 'Bearer ' + pair.token },
    });
  assert.equal((await device('events?month=2099-12')).status, 403);
  assert.equal(
    (
      await call('/api/desktop/connections', {
        method: 'POST',
        body: { action: 'approve', id: pair.id, store: 'qa-a' },
        headers: { 'oai-authenticated-user-id': owner.user.id },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: other,
        method: 'POST',
        body: { action: 'approve', id: pair.id, store: 'qa-a' },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: player,
        method: 'POST',
        body: { action: 'approve', id: pair.id, store: 'qa-a' },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: owner,
        method: 'POST',
        body: { action: 'approve', id: pair.id, store: 'qa-a' },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: owner,
        method: 'POST',
        body: { action: 'approve', id: pair.id, store: 'qa-a' },
      })
    ).status,
    409,
  );
  let poll = await (await device('poll', {})).json();
  assert.equal(poll.store.id, 'qa-a');
  assert.equal(poll.state, 'active');
  assert.equal(
    (await call('/api/shop', { headers: { authorization: 'Bearer ' + pair.token } }))
      .status,
    401,
  );
  assert.equal((await device('events?month=2099-12&store=qa-b')).status, 403);
  assert.equal((await device('credits')).status, 404);
  const body = {
    store: 'qa-a',
    title: 'Copa de presença',
    description: 'Teste',
    location: 'Local',
    date: '2099-12-20',
    time: '14:00',
    game: 'pokemon',
    type: 'tournament',
    status: 'published',
    revision: 0,
    link: '',
    checkinEnabled: true,
  };
  let e = await (
    await call('/api/calendar', { actor: owner, method: 'POST', body })
  ).json();
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        actor: player,
        method: 'POST',
        body: { store: 'qa-a', event: e.id, action: 'checkin' },
      })
    ).status,
    200,
  );
  let list = await (await device('events?month=2099-12')).json();
  assert.equal(list.events.length, 1);
  assert.equal(list.events[0].checkins[0].accountId, player.user.id);
  assert.equal(list.events[0].checkins[0].confirmedAt, null);
  assert.equal(
    (await device('confirm', { event: e.id, accounts: [player.user.id, 'not-a-player'] }))
      .status,
    409,
  );
  assert.equal(
    sqlite.prepare('SELECT confirmed_at FROM calendar_checkins').get().confirmed_at,
    null,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await device('confirm', { event: e.id, accounts: [player.user.id] })).status,
      200,
    );
  const first = sqlite
    .prepare('SELECT confirmed_at,confirmed_by FROM calendar_checkins')
    .get();
  assert.ok(first.confirmed_at);
  const bulk = Array.from({ length: 100 }, (_, i) => 'bulk-' + i);
  for (const id of bulk)
    sqlite
      .prepare(
        "INSERT INTO calendar_checkins(scope,event_id,user_id,name,status,created_at) VALUES('qa-a',?,?,?,'active',?)",
      )
      .run(e.id, id, 'Jogador de lote ' + id, new Date().toISOString());
  assert.equal((await device('confirm', { event: e.id, accounts: bulk })).status, 200);
  assert.equal(
    sqlite
      .prepare(
        "SELECT count(*) n FROM calendar_checkins WHERE user_id LIKE 'bulk-%' AND confirmed_at IS NOT NULL",
      )
      .get().n,
    100,
  );
  sqlite.prepare("DELETE FROM calendar_checkins WHERE user_id LIKE 'bulk-%'").run();
  assert.equal(first.confirmed_by, owner.user.id);
  list = await (await device('events?month=2099-12')).json();
  assert.equal(list.events[0].checkins[0].confirmedAt, first.confirmed_at);
  assert.ok(list.events[0].checkins[0].rankingId.startsWith('DK-'));
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        actor: player,
        method: 'POST',
        body: { store: 'qa-a', event: e.id, action: 'cancel' },
      })
    ).status,
    200,
  );
  assert.equal(
    (await device('confirm', { event: e.id, accounts: [player.user.id] })).status,
    409,
  );
  assert.equal(
    sqlite.prepare('SELECT confirmed_at FROM calendar_checkins').get().confirmed_at,
    null,
  );
  await call('/api/calendar/checkin', {
    actor: player,
    method: 'POST',
    body: { store: 'qa-a', event: e.id, action: 'checkin' },
  });
  list = await (await device('events?month=2099-12')).json();
  assert.equal(list.events[0].checkins[0].confirmedAt, null);
  await call('/api/calendar', {
    actor: owner,
    method: 'POST',
    body: { ...e, status: 'cancelled' },
  });
  assert.equal(
    (await device('confirm', { event: e.id, accounts: [player.user.id] })).status,
    409,
  );
  sqlite
    .prepare("UPDATE store_members SET role='player' WHERE store='qa-a' AND user=?")
    .run(owner.user.id);
  assert.equal((await device('events?month=2099-12')).status, 403);
  sqlite
    .prepare("UPDATE store_members SET role='owner' WHERE store='qa-a' AND user=?")
    .run(owner.user.id);
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: other,
        method: 'POST',
        body: { action: 'revoke', id: pair.id },
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await call('/api/desktop/connections', {
        actor: owner,
        method: 'POST',
        body: { action: 'revoke', id: pair.id },
      })
    ).status,
    200,
  );
  assert.equal((await device('poll', {})).status, 401);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM shop_wallets').get().n, 0);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM loyalty_ledger').get().n, 0);
  sqlite.close();
});
