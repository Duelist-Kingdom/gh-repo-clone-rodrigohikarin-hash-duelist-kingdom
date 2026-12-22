import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture } from './helpers/calendar-fixture.mjs';
import { eventCheckin } from '../public/calendar-actions.js';

const base = {
  store: 'qa-a',
  revision: 0,
  title: 'Copa de exemplo',
  date: '2099-12-20',
  time: '14:00',
  game: 'pokemon',
  type: 'tournament',
  status: 'published',
  location: 'Loja fictícia',
  description: '',
  link: '',
  checkinEnabled: true,
  tournamentId: 'cup',
};
async function setup() {
  const f = await calendarFixture();
  const canonical =
    'DK-' +
    f.accounts.player.user.id
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 32);
  function tournament(scope = 'qa-a', id = 'cup', date = base.date, game = 'pokemon') {
    const e = {
      id,
      name: 'Copa com placar',
      date,
      game,
      status: 'done',
      structure: 'swiss',
      rounds: 1,
      players: [
        { id: 'p', name: 'Jogador', rankingId: canonical },
        { id: 'q', name: 'Adversário', rankingId: 'RIVAL' },
      ],
      matches: [{ round: 1, table: 1, a: 'p', b: 'q', result: 'a' }],
    };
    f.sqlite
      .prepare(
        'INSERT INTO tournaments(owner_id,id,name,event_date,status,data,updated_at)VALUES(?,?,?,?,?,?,?)',
      )
      .run(scope, id, e.name, e.date, e.status, JSON.stringify(e), e.date);
  }
  const request = (path, body, actor = f.accounts.player, extra = {}) =>
    f.call(path, { actor, method: 'POST', body, ...extra });
  async function announce(body = base, actor = f.accounts.owner) {
    const r = await request('/api/calendar', body, actor);
    assert.equal(r.status, 200, await r.clone().text());
    return r.json();
  }
  async function performance(actor = f.accounts.player) {
    const r = await f.call(
      '/api/player-performance?from=2099-12&to=2099-12&game=pokemon',
      { actor },
    );
    assert.equal(r.status, 200);
    return r.json();
  }
  return { ...f, tournament, request, announce, performance };
}
test('Deck: pré-check-in alimenta desempenho por conta e loja; diário tem prioridade e placares são preservados', async () => {
  const f = await setup();
  try {
    f.tournament();
    let announcement = await f.announce();
    const body = {
      store: 'qa-a',
      event: announcement.id,
      action: 'checkin',
      deck: '  Aurora   Azul  ',
      deckRevision: 0,
      user: f.accounts.owner.user.id,
    };
    let r = await f.request('/api/calendar/checkin', body);
    assert.equal(r.status, 200, await r.clone().text());
    const row = f.sqlite.prepare('SELECT * FROM calendar_checkins').get();
    assert.equal(row.user_id, f.accounts.player.user.id);
    assert.equal(row.deck, 'Aurora Azul');
    let p = await f.performance();
    assert.equal(p.decks[0].name, 'Aurora Azul');
    assert.equal(p.decks[0].winRate, 100);
    assert.equal(p.events[0].deckSource, 'checkin');
    const calendar = await (
      await f.call('/api/calendar?month=2099-12', { actor: f.accounts.player })
    ).json();
    assert.equal(calendar.events[0].myDeck, 'Aurora Azul');
    assert.equal(calendar.events[0].myDeckRevision, 1);
    for (const actor of [undefined, f.accounts.other, f.accounts.owner]) {
      const data = await (await f.call('/api/calendar?month=2099-12', { actor })).json();
      assert.ok(!JSON.stringify(data).includes('Aurora Azul'));
    }
    const roster = await (
      await f.call('/api/calendar/checkins?store=qa-a&event=' + announcement.id, {
        actor: f.accounts.owner,
      })
    ).json();
    assert.ok(!JSON.stringify(roster).includes('Aurora Azul'));
    assert.equal((await f.performance(f.accounts.other)).events.length, 0);
    assert.equal(
      (
        await f.request('/api/calendar/checkin', body, f.accounts.other, {
          headers: { 'x-avalon-account': f.accounts.player.user.id },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await f.request('/api/calendar/checkin', {
          ...body,
          deck: 'Solar',
          deckRevision: 1,
        })
      ).status,
      200,
    );
    assert.equal(
      (await f.request('/api/calendar/checkin', { ...body, deck: 'Desatualizado' }))
        .status,
      409,
    );
    // Cliente antigo não apaga o deck que já foi informado.
    assert.equal(
      (
        await f.request('/api/calendar/checkin', {
          store: 'qa-a',
          event: announcement.id,
          action: 'checkin',
        })
      ).status,
      200,
    );
    assert.equal((await f.performance()).decks[0].name, 'Solar');
    f.sqlite
      .prepare('UPDATE stores SET data=? WHERE id=?')
      .run(JSON.stringify({ name: 'Outra loja', published: true }), 'qa-b');
    f.tournament('qa-b');
    const b = await f.announce({ ...base, store: 'qa-b' }, f.accounts.other);
    assert.equal(
      (
        await f.request('/api/calendar/checkin', {
          ...body,
          store: 'qa-b',
          event: b.id,
          deck: 'Guardião',
        })
      ).status,
      200,
    );
    p = await f.performance();
    assert.equal(p.events.length, 2);
    assert.deepEqual(new Set(p.decks.map((d) => d.name)), new Set(['Solar', 'Guardião']));
    const before = f.sqlite.prepare('SELECT * FROM tournaments ORDER BY owner_id').all();
    const note = {
      scope: 'qa-a',
      event: 'cup',
      revision: 0,
      eventRevision: 1,
      deck: 'Correção no diário',
      goal: 'Teste',
      learning: 'Teste privado',
    };
    assert.equal(
      (
        await f.call('/api/player-performance', {
          actor: f.accounts.player,
          method: 'PUT',
          body: note,
        })
      ).status,
      200,
    );
    p = await f.performance();
    assert.equal(p.events.find((e) => e.scope === 'qa-a').deckSource, 'diary');
    assert.ok(p.decks.some((d) => d.name === note.deck));
    assert.equal(
      f.sqlite.prepare("SELECT deck FROM calendar_checkins WHERE scope='qa-a'").get()
        .deck,
      'Solar',
    );
    assert.deepEqual(
      f.sqlite.prepare('SELECT * FROM tournaments ORDER BY owner_id').all(),
      before,
    );
  } finally {
    f.sqlite.close();
  }
});
test('Deck: validação, cancelamento, vínculo explícito e proteção contra associações ambíguas', async () => {
  const f = await setup();
  try {
    f.tournament();
    const a = await f.announce({ ...base, tournamentId: '' });
    const body = {
      store: 'qa-a',
      event: a.id,
      action: 'checkin',
      deck: 'Aurora',
      deckRevision: 0,
    };
    assert.equal((await f.request('/api/calendar/checkin', body, undefined)).status, 200); // sessão padrão do jogador
    assert.equal((await f.performance()).decks.length, 0); // data/nome iguais não vinculam
    for (const deck of ['x'.repeat(101), 'texto\nquebrado', 42])
      assert.equal(
        (await f.request('/api/calendar/checkin', { ...body, deck, deckRevision: 1 }))
          .status,
        400,
      );
    assert.equal(
      (
        await f.request(
          '/api/calendar/checkin',
          { ...body, deckRevision: 1 },
          f.accounts.player,
          { requestOrigin: 'https://outro.test' },
        )
      ).status,
      403,
    );
    assert.equal(
      (await f.call('/api/calendar/checkin', { method: 'POST', body })).status,
      401,
    );
    const linked = await f.announce({ ...a, tournamentId: 'cup' });
    assert.equal((await f.performance()).decks[0].name, 'Aurora');
    f.tournament('qa-a', 'second');
    assert.equal(
      (
        await f.request(
          '/api/calendar',
          { ...linked, tournamentId: 'second' },
          f.accounts.owner,
        )
      ).status,
      409,
    );
    assert.equal(
      (await f.request('/api/calendar', { ...base, id: 'duplicate' }, f.accounts.owner))
        .status,
      409,
    );
    assert.equal(
      (await f.request('/api/calendar', { ...base, store: 'qa-b' }, f.accounts.owner))
        .status,
      403,
    );
    assert.equal(
      (
        await f.request(
          '/api/calendar',
          { ...base, id: 'missing', tournamentId: 'missing' },
          f.accounts.owner,
        )
      ).status,
      404,
    );
    assert.equal(
      (
        await f.request(
          '/api/calendar',
          { ...base, id: 'wrong-date', date: '2099-12-21' },
          f.accounts.owner,
        )
      ).status,
      400,
    );
    // Uma duplicação legada não escolhe arbitrariamente um dos decks.
    f.sqlite
      .prepare("INSERT INTO store_records(store,kind,id,data)VALUES(?,'calendar',?,?)")
      .run('qa-a', 'legacy-copy', JSON.stringify(linked));
    f.sqlite
      .prepare(
        "INSERT INTO calendar_checkins(scope,event_id,user_id,name,status,created_at,deck)VALUES(?,?,?,?,'active',?,?)",
      )
      .run(
        'qa-a',
        'legacy-copy',
        f.accounts.player.user.id,
        'Jogador',
        '2099-12-01',
        'Outro deck',
      );
    let p = await f.performance();
    assert.equal(p.decks.length, 0);
    assert.equal(p.events[0].deckAmbiguous, true);
    assert.equal(
      (
        await f.request('/api/calendar/checkin', {
          store: 'qa-a',
          event: 'legacy-copy',
          action: 'cancel',
        })
      ).status,
      200,
    );
    assert.equal((await f.performance()).decks[0].name, 'Aurora');
    assert.equal(
      (await f.request('/api/calendar/checkin', { ...body, action: 'cancel' })).status,
      200,
    );
    assert.equal((await f.performance()).decks.length, 0);
    // Não é possível mudar o deck depois do início.
    f.sqlite
      .prepare(
        "UPDATE store_records SET data=json_set(data,'$.date','2020-01-01') WHERE id=?",
      )
      .run(a.id);
    assert.equal(
      (await f.request('/api/calendar/checkin', { ...body, deckRevision: 1 })).status,
      409,
    );
  } finally {
    f.sqlite.close();
  }
});
test('Deck: organizador independente usa só seus torneios; campo é escapado e não aparece para visitantes', async () => {
  const f = await setup();
  try {
    const scope = 'organizer:' + f.accounts.owner.user.id;
    f.tournament(scope);
    const a = await f.announce({
      ...base,
      store: '@organizer',
      organizerName: 'Organizador fictício',
    });
    assert.equal(
      (
        await f.request('/api/calendar/checkin', {
          store: '@organizer',
          event: a.id,
          action: 'checkin',
          deck: 'Líder <Azul>',
          deckRevision: 0,
        })
      ).status,
      200,
    );
    assert.equal((await f.performance()).decks[0].name, 'Líder <Azul>');
    assert.equal(
      (
        await f.request(
          '/api/calendar',
          { ...a, revision: 0, id: 'another', tournamentId: 'cup' },
          f.accounts.other,
        )
      ).status,
      404,
    );
    const h = eventCheckin(
      {
        ...base,
        id: a.id,
        store: '@organizer',
        myDeck: '"><img src=x>',
        myDeckRevision: 1,
        myCheckin: true,
      },
      true,
    );
    assert.ok(!h.includes('<img'));
    assert.ok(h.includes('data-checkin-deck'));
    assert.ok(!eventCheckin({ ...base, myDeck: 'PRIVADO' }, false).includes('PRIVADO'));
  } finally {
    f.sqlite.close();
  }
});
