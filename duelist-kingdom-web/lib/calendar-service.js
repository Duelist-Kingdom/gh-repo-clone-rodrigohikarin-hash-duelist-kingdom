import { GAMES } from './swiss-core.mjs';
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const text = (v, max, required = true) => {
  if (typeof v !== 'string' || v.trim().length > max || (required && !v.trim()))
    fail('Preencha os campos obrigatórios dentro dos limites.');
  return v.trim();
};
const date = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number(v.slice(0, 4)) >= 2020 &&
  !Number.isNaN(Date.parse(v + 'T12:00:00Z')) &&
  new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v;
export async function calendar(db, req) {
  try {
    const url = new URL(req.url),
      user = req.headers.get('oai-authenticated-user-id') || '';
    if (req.method === 'GET') {
      const month = url.searchParams.get('month') || new Date().toISOString().slice(0, 7),
        game = url.searchParams.get('game') || '',
        store = url.searchParams.get('store') || '',
        kind = url.searchParams.get('type') || '';
      if (
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
        (game && !Object.hasOwn(GAMES, game) && game !== 'other') ||
        (kind && !['tournament', 'event'].includes(kind)) ||
        store.length > 200
      )
        fail('Filtros inválidos.');
      const stores = (
        await db
          .prepare(
            "SELECT id,data FROM stores WHERE json_extract(data,'$.published')=1 ORDER BY json_extract(data,'$.name') LIMIT 500",
          )
          .all()
      ).results.map((s) => ({ id: s.id, name: JSON.parse(s.data).name }));
      const managed = user
        ? (
            await db
              .prepare(
                "SELECT s.id,s.data FROM stores s JOIN store_members m ON m.store=s.id WHERE m.user=? AND m.role IN ('owner','staff') ORDER BY json_extract(s.data,'$.name') LIMIT 200",
              )
              .bind(user)
              .all()
          ).results.map((s) => ({
            id: s.id,
            name: JSON.parse(s.data).name,
            published: !!JSON.parse(s.data).published,
          }))
        : [];
      if (user)
        managed.push({
          id: '@organizer',
          name: 'Organizador independente',
          published: true,
        });
      const rows = await db
        .prepare(
          "SELECT r.store,r.id,r.data,s.data AS shop FROM store_records r JOIN stores s ON s.id=r.store WHERE r.kind='calendar' AND json_extract(s.data,'$.published')=1 AND json_extract(r.data,'$.status') IN ('published','cancelled') AND json_extract(r.data,'$.date')>=? AND json_extract(r.data,'$.date')<=? ORDER BY json_extract(r.data,'$.date'),json_extract(r.data,'$.time'),r.id LIMIT 1001",
        )
        .bind(month + '-01', month + '-31')
        .all();
      if (rows.results.length > 1000)
        fail(
          'Este mês tem muitos eventos. Consulte a organização para ajustar a agenda.',
          413,
        );
      const organizerRows = await db
        .prepare(
          "SELECT id,data FROM calendar_organizer_events WHERE json_extract(data,'$.status') IN ('published','cancelled') AND json_extract(data,'$.date')>=? AND json_extract(data,'$.date')<=? ORDER BY json_extract(data,'$.date'),json_extract(data,'$.time'),id LIMIT 1001",
        )
        .bind(month + '-01', month + '-31')
        .all();
      if (organizerRows.results.length)
        stores.push({ id: '@organizer', name: 'Organizadores independentes' });
      const events = rows.results
        .map((r) => ({
          ...JSON.parse(r.data),
          id: r.id,
          store: r.store,
          storeName: JSON.parse(r.shop).name,
        }))
        .concat(
          organizerRows.results.map((r) => ({
            ...JSON.parse(r.data),
            id: r.id,
            store: '@organizer',
            storeName: JSON.parse(r.data).organizerName,
          })),
        )
        .filter(
          (e) =>
            (!game || e.game === game) &&
            (!store || e.store === store) &&
            (!kind || e.type === kind),
        );
      if (events.length > 1000) fail('Este mês tem muitos eventos.', 413);
      events.sort(
        (a, b) =>
          (a.date + a.time).localeCompare(b.date + b.time) || a.id.localeCompare(b.id),
      );
      const mine = user
        ? (
            await db
              .prepare(
                "SELECT r.store,r.id,r.data,s.data AS shop FROM store_records r JOIN stores s ON s.id=r.store JOIN store_members m ON m.store=r.store WHERE r.kind='calendar' AND m.user=? AND m.role IN ('owner','staff') AND json_extract(r.data,'$.date')>=? AND json_extract(r.data,'$.date')<=? ORDER BY json_extract(r.data,'$.date') LIMIT 1000",
              )
              .bind(user, month + '-01', month + '-31')
              .all()
          ).results.map((r) => ({
            ...JSON.parse(r.data),
            id: r.id,
            store: r.store,
            storeName: JSON.parse(r.shop).name,
          }))
        : [];
      if (user) {
        const own = await db
          .prepare(
            "SELECT id,data FROM calendar_organizer_events WHERE owner_id=? AND json_extract(data,'$.date')>=? AND json_extract(data,'$.date')<=? LIMIT 1000",
          )
          .bind(user, month + '-01', month + '-31')
          .all();
        mine.push(
          ...own.results.map((r) => ({
            ...JSON.parse(r.data),
            id: r.id,
            store: '@organizer',
            storeName: JSON.parse(r.data).organizerName,
          })),
        );
        const checks = await db
          .prepare(
            'SELECT scope,event_id,status,deck,deck_revision FROM calendar_checkins WHERE user_id=?',
          )
          .bind(user)
          .all();
        const mineChecks = new Map(
          checks.results.map((c) => [JSON.stringify([c.scope, c.event_id]), c]),
        );
        for (const event of events) {
          const check = mineChecks.get(JSON.stringify([event.store, event.id]));
          event.myCheckin = check?.status === 'active';
          event.myDeck = event.myCheckin ? check.deck : '';
          event.myDeckRevision = check?.deck_revision || 0;
          event.myAccountId = user;
        }
      }
      const present = (e) => {
        const { imageKey, ...safe } = e;
        return {
          ...safe,
          imageUrl: imageKey
            ? '/api/calendar/media?' +
              new URLSearchParams({ store: e.store, event: e.id })
            : null,
          checkinEnabled: e.checkinEnabled !== false,
        };
      };
      return json({
        month,
        events: events.map(present),
        stores,
        managedStores: managed,
        managedEvents: mine.map(present),
        authenticated: !!user,
        games: GAMES,
      });
    }
    if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405);
    if (!user) fail('Entre na sua conta para publicar.', 401);
    if (req.headers.get('origin') !== url.origin) fail('Origem inválida.', 403);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 20000) fail('Evento muito grande.', 413);
    let b;
    try {
      b = JSON.parse(raw);
    } catch {
      fail('Dados inválidos.');
    }
    const store = text(b.store, 200),
      independent = store === '@organizer',
      member = independent
        ? { role: 'owner' }
        : await db
            .prepare('SELECT role FROM store_members WHERE store=? AND user=?')
            .bind(store, user)
            .first();
    if (!member || !['owner', 'staff'].includes(member.role))
      fail('Somente a gestão desta loja pode publicar eventos.', 403);
    const shop = independent
      ? { data: JSON.stringify({ published: true }) }
      : await db.prepare('SELECT data FROM stores WHERE id=?').bind(store).first();
    if (!shop) fail('Loja não encontrada.', 404);
    const id = b.id ? text(b.id, 100) : crypto.randomUUID();
    const old = independent
      ? await db
          .prepare('SELECT data FROM calendar_organizer_events WHERE id=? AND owner_id=?')
          .bind(id, user)
          .first()
      : await db
          .prepare(
            "SELECT data FROM store_records WHERE store=? AND kind='calendar' AND id=?",
          )
          .bind(store, id)
          .first();
    const previous = old ? JSON.parse(old.data) : null;
    if (!Number.isSafeInteger(b.revision) || b.revision !== (previous?.revision || 0))
      fail('Este evento mudou. Atualize a página antes de editar.', 409);
    if (
      !['draft', 'published', 'cancelled'].includes(b.status) ||
      !['tournament', 'event'].includes(b.type)
    )
      fail('Tipo ou situação inválidos.');
    if (b.status !== 'draft' && !JSON.parse(shop.data).published)
      fail('Publique o perfil da loja na área de lojas antes de anunciar na agenda.');
    if (!date(b.date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(b.time))
      fail('Data ou horário inválidos.');
    if (!Object.hasOwn(GAMES, b.game) && b.game !== 'other') fail('Jogo inválido.');
    if (b.checkinEnabled !== undefined && typeof b.checkinEnabled !== 'boolean')
      fail('Opção de pré-check-in inválida.');
    const tournamentId = text(
      b.tournamentId === undefined ? previous?.tournamentId || '' : b.tournamentId,
      100,
      false,
    );
    if (tournamentId) {
      if (b.type !== 'tournament')
        fail('Selecione um torneio somente em anúncios de torneios.');
      const scope = independent ? 'organizer:' + user : store;
      const tournament = await db
        .prepare('SELECT data FROM tournaments WHERE owner_id=? AND id=?')
        .bind(scope, tournamentId)
        .first();
      if (!tournament) fail('Torneio não encontrado nesta loja ou organização.', 404);
      const t = JSON.parse(tournament.data);
      if (t.date !== b.date || (t.game || 'yugioh') !== b.game)
        fail('O torneio precisa ter o mesmo jogo e a mesma data do anúncio.');
      const duplicate = independent
        ? await db
            .prepare(
              "SELECT id FROM calendar_organizer_events WHERE owner_id=? AND id<>? AND json_extract(data,'$.tournamentId')=? LIMIT 1",
            )
            .bind(user, id, tournamentId)
            .first()
        : await db
            .prepare(
              "SELECT id FROM store_records WHERE store=? AND kind='calendar' AND id<>? AND json_extract(data,'$.tournamentId')=? LIMIT 1",
            )
            .bind(store, id, tournamentId)
            .first();
      if (duplicate)
        fail(
          'Este torneio já está ligado a outro anúncio. Edite o anúncio existente.',
          409,
        );
    }
    if (
      previous &&
      ((previous.tournamentId && tournamentId !== previous.tournamentId) ||
        previous.game !== b.game ||
        previous.date !== b.date ||
        previous.type !== b.type)
    ) {
      const decks = await db
        .prepare(
          "SELECT 1 FROM calendar_checkins WHERE scope=? AND event_id=? AND deck<>'' LIMIT 1",
        )
        .bind(store, id)
        .first();
      if (decks)
        fail(
          'Este anúncio já recebeu decks. Preserve o jogo, a data e o vínculo com o torneio.',
          409,
        );
    }
    let link = text(b.link || '', 1000, false);
    if (link) {
      let parsed;
      try {
        parsed = new URL(link);
      } catch {
        fail('Link inválido.');
      }
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
        fail('Use um link HTTPS válido.');
      link = parsed.href;
    }
    const data = {
      title: text(b.title, 120),
      description: text(b.description || '', 3000, false),
      location: text(b.location, 250),
      date: b.date,
      time: b.time,
      game: b.game,
      type: b.type,
      status: b.status,
      link,
      tournamentId,
      ...(independent ? { organizerName: text(b.organizerName, 80) } : {}),
      checkinEnabled:
        b.checkinEnabled === undefined
          ? previous?.checkinEnabled !== false
          : b.checkinEnabled === true,
      ...(previous?.imageKey ? { imageKey: previous.imageKey } : {}),
      revision: (previous?.revision || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    const result = independent
      ? old
        ? await db
            .prepare(
              "UPDATE calendar_organizer_events SET data=? WHERE id=? AND owner_id=? AND json_extract(data,'$.revision')=?",
            )
            .bind(JSON.stringify(data), id, user, b.revision)
            .run()
        : await db
            .prepare(
              'INSERT INTO calendar_organizer_events(id,owner_id,data) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING',
            )
            .bind(id, user, JSON.stringify(data))
            .run()
      : old
        ? await db
            .prepare(
              "UPDATE store_records SET data=? WHERE store=? AND kind='calendar' AND id=? AND json_extract(data,'$.revision')=?",
            )
            .bind(JSON.stringify(data), store, id, b.revision)
            .run()
        : await db
            .prepare(
              "INSERT INTO store_records(store,kind,id,data) VALUES(?,'calendar',?,?) ON CONFLICT(store,kind,id) DO NOTHING",
            )
            .bind(store, id, JSON.stringify(data))
            .run();
    if (!result.meta.changes) fail('Este evento mudou. Atualize a página.', 409);
    return json({ id, store, ...data });
  } catch (error) {
    return json(
      {
        error: error.status
          ? error.message
          : 'Não foi possível consultar ou salvar a agenda.',
      },
      error.status || 500,
    );
  }
}
