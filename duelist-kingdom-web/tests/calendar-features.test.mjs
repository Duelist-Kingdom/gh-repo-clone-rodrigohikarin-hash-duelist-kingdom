import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture, png } from './helpers/calendar-fixture.mjs';

test('Calendário: imagem protegida por responsável/publicação, pré-check-in da própria conta e organizador sem loja', async () => {
  const {
    sqlite,
    objects,
    call,
    accounts: { owner, other, player },
  } = await calendarFixture();
  const body = {
    store: 'qa-a',
    revision: 0,
    title: 'Encontro de teste',
    description: 'Teste local',
    location: 'Local de teste',
    date: '2099-12-20',
    time: '14:00',
    game: 'pokemon',
    type: 'tournament',
    status: 'draft',
    link: '',
    checkinEnabled: true,
  };
  const save = async (actor, value) => {
    const r = await call('/api/calendar', { actor, method: 'POST', body: value });
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  };
  let event = await save(owner, body);
  const endpoint = () =>
    '/api/calendar/media?' +
    new URLSearchParams({ store: 'qa-a', event: event.id, revision: event.revision });
  const upload = (actor) =>
    call(endpoint(), {
      actor,
      method: 'PUT',
      bytes: png(),
      headers: { 'content-type': 'image/png' },
    });
  assert.equal((await upload(other)).status, 403);
  assert.equal((await upload(player)).status, 403);
  assert.equal((await upload()).status, 401);
  assert.equal(
    (
      await call(endpoint(), {
        actor: owner,
        method: 'PUT',
        bytes: Buffer.from('<svg/>'),
        headers: { 'content-type': 'image/svg+xml' },
      })
    ).status,
    415,
  );
  assert.equal(
    (
      await call(endpoint(), {
        actor: owner,
        method: 'PUT',
        bytes: Buffer.from('not PNG'),
        headers: { 'content-type': 'image/png' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call(endpoint(), {
        actor: owner,
        method: 'PUT',
        bytes: new Uint8Array(4 * 1024 * 1024 + 1),
        headers: { 'content-type': 'image/png' },
      })
    ).status,
    413,
  );
  let response = await upload(owner);
  assert.equal(response.status, 200);
  let media = await response.json();
  event.revision = media.revision;
  assert.equal((await call(media.imageUrl)).status, 404);
  assert.equal((await call(media.imageUrl, { actor: owner })).status, 200);
  assert.equal((await call(media.imageUrl, { actor: other })).status, 404);
  event = await save(owner, { ...event, status: 'published' });
  assert.equal((await call(media.imageUrl)).status, 200);
  let publicData = await (await call('/api/calendar?month=2099-12')).json();
  assert.equal(publicData.authenticated, false);
  assert.equal(publicData.events[0].imageKey, undefined);
  assert.ok(publicData.events[0].imageUrl);
  const check = {
    store: 'qa-a',
    event: event.id,
    action: 'checkin',
    user: owner.user.id,
    name: 'Forged name',
  };
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        method: 'POST',
        body: check,
        headers: { 'oai-authenticated-user-id': player.user.id },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        actor: player,
        method: 'POST',
        body: check,
        requestOrigin: 'https://evil.test',
      })
    ).status,
    403,
  );
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await call('/api/calendar/checkin', {
          actor: player,
          method: 'POST',
          body: check,
        })
      ).status,
      200,
    );
  assert.equal(sqlite.prepare('SELECT count(*) n FROM calendar_checkins').get().n, 1);
  assert.equal(
    sqlite.prepare('SELECT user_id,name FROM calendar_checkins').get().user_id,
    player.user.id,
  );
  assert.equal(
    sqlite.prepare('SELECT name FROM calendar_checkins').get().name,
    player.user.name,
  );
  const list =
    '/api/calendar/checkins?' + new URLSearchParams({ store: 'qa-a', event: event.id });
  assert.equal((await call(list, { actor: other })).status, 403);
  assert.equal((await call(list, { actor: player })).status, 403);
  const roster = await (await call(list, { actor: owner })).json();
  assert.equal(roster.total, 1);
  assert.equal(roster.checkins[0].email, undefined);
  publicData = await (
    await call('/api/calendar?month=2099-12', { actor: player })
  ).json();
  assert.equal(publicData.events[0].myCheckin, true);
  publicData = await (await call('/api/calendar?month=2099-12', { actor: other })).json();
  assert.equal(publicData.events[0].myCheckin, false);
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        actor: player,
        method: 'POST',
        body: { ...check, action: 'cancel' },
      })
    ).status,
    200,
  );
  event = await save(owner, { ...event, checkinEnabled: false });
  assert.equal(
    (await call('/api/calendar/checkin', { actor: player, method: 'POST', body: check }))
      .status,
    409,
  );
  event = await save(owner, { ...event, checkinEnabled: true, status: 'cancelled' });
  assert.equal(
    (await call('/api/calendar/checkin', { actor: player, method: 'POST', body: check }))
      .status,
    409,
  );
  event = await save(owner, { ...event, status: 'draft' });
  assert.equal((await call(media.imageUrl)).status, 404);
  event = await save(owner, { ...event, status: 'published', date: '2020-01-01' });
  assert.equal(
    (await call('/api/calendar/checkin', { actor: player, method: 'POST', body: check }))
      .status,
    409,
  );
  sqlite
    .prepare("UPDATE stores SET data=json_set(data,'$.published',0) WHERE id='qa-a'")
    .run();
  assert.equal((await call(media.imageUrl)).status, 404);
  let independent = await save(other, {
    ...body,
    store: '@organizer',
    organizerName: 'Comunidade independente',
    status: 'published',
  });
  assert.equal(
    (
      await call('/api/calendar', {
        actor: owner,
        method: 'POST',
        body: { ...independent, title: 'Invasão' },
      })
    ).status,
    409,
  );
  const orgMedia =
    '/api/calendar/media?' +
    new URLSearchParams({
      store: '@organizer',
      event: independent.id,
      revision: independent.revision,
    });
  assert.equal(
    (
      await call(orgMedia, {
        actor: owner,
        method: 'PUT',
        bytes: png(),
        headers: { 'content-type': 'image/png' },
      })
    ).status,
    403,
  );
  const orgUpload = await call(orgMedia, {
    actor: other,
    method: 'PUT',
    bytes: png(),
    headers: { 'content-type': 'image/png' },
  });
  assert.equal(orgUpload.status, 200);
  const orgImage = await orgUpload.json();
  assert.equal((await call(orgImage.imageUrl)).status, 200);
  assert.equal(
    (
      await call('/api/calendar/checkin', {
        actor: player,
        method: 'POST',
        body: { ...check, store: '@organizer', event: independent.id },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await call(
        '/api/calendar/checkins?' +
          new URLSearchParams({ store: '@organizer', event: independent.id }),
        { actor: owner },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await (
        await call(
          '/api/calendar/checkins?' +
            new URLSearchParams({ store: '@organizer', event: independent.id }),
          { actor: other },
        )
      ).json()
    ).total,
    1,
  );
  assert.equal(sqlite.prepare('SELECT count(*) n FROM shop_wallets').get().n, 0);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM loyalty_ledger').get().n, 0);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM stores').get().n, 2);
  const deletion = await call(
    '/api/calendar/media?' +
      new URLSearchParams({
        store: '@organizer',
        event: independent.id,
        revision: orgImage.revision,
      }),
    { actor: other, method: 'DELETE' },
  );
  assert.equal(deletion.status, 200);
  assert.equal((await call(orgImage.imageUrl)).status, 404);
  assert.equal(objects.size, 1);
  sqlite.close();
});
