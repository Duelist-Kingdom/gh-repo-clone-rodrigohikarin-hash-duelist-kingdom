import { boundedBytes, imageDimensions } from './player-profile-media.mjs';
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};

export async function calendarRecord(db, store, id, user) {
  if (
    typeof store !== 'string' ||
    !store ||
    store.length > 200 ||
    typeof id !== 'string' ||
    !id ||
    id.length > 100
  )
    fail('Evento inválido.');
  if (store === '@organizer') {
    const row = await db
      .prepare('SELECT owner_id,data FROM calendar_organizer_events WHERE id=?')
      .bind(id)
      .first();
    if (!row) fail('Evento não encontrado.', 404);
    return {
      data: JSON.parse(row.data),
      raw: row.data,
      managed: !!user && row.owner_id === user,
      published: true,
    };
  }
  const row = await db
    .prepare(
      "SELECT r.data,s.data AS shop FROM store_records r JOIN stores s ON s.id=r.store WHERE r.store=? AND r.id=? AND r.kind='calendar'",
    )
    .bind(store, id)
    .first();
  if (!row) fail('Evento não encontrado.', 404);
  const member = user
    ? await db
        .prepare('SELECT role FROM store_members WHERE store=? AND user=?')
        .bind(store, user)
        .first()
    : null;
  return {
    data: JSON.parse(row.data),
    raw: row.data,
    managed: !!member && ['owner', 'staff'].includes(member.role),
    published: !!JSON.parse(row.shop).published,
  };
}
const visible = (r) => r.published && ['published', 'cancelled'].includes(r.data.status);
const recordExists = (store) =>
  store === '@organizer'
    ? 'EXISTS(SELECT 1 FROM calendar_organizer_events WHERE id=? AND data=?)'
    : "EXISTS(SELECT 1 FROM store_records WHERE store=? AND kind='calendar' AND id=? AND data=?)";
const recordArgs = (store, id, raw) =>
  store === '@organizer' ? [id, raw] : [store, id, raw];

export async function calendarExtras(db, bucket, req, user, path) {
  try {
    const url = new URL(req.url),
      uid = user?.id || '';
    if (path === 'media') {
      const store = url.searchParams.get('store'),
        id = url.searchParams.get('event'),
        r = await calendarRecord(db, store, id, uid);
      if (req.method === 'GET') {
        if (!r.managed && !visible(r)) fail('Imagem não encontrada.', 404);
        if (!r.data.imageKey || !bucket) fail('Imagem não encontrada.', 404);
        const object = await bucket.get(r.data.imageKey);
        if (!object) fail('Imagem não encontrada.', 404);
        return new Response(object.body, {
          headers: {
            'Content-Type': object.httpMetadata?.contentType || 'image/jpeg',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
          },
        });
      }
      if (!['PUT', 'DELETE'].includes(req.method)) fail('Método não permitido.', 405);
      if (!uid) fail('Entre na sua conta.', 401);
      if (req.headers.get('origin') !== url.origin) fail('Origem inválida.', 403);
      if (!r.managed)
        fail('Somente a organização responsável pode alterar esta imagem.', 403);
      if (!bucket) fail('Armazenamento indisponível.', 503);
      if (Number(url.searchParams.get('revision')) !== r.data.revision)
        fail('O evento mudou. Atualize antes de enviar a imagem.', 409);
      let key = null;
      if (req.method === 'PUT') {
        const type = (req.headers.get('content-type') || '')
          .split(';')[0]
          .trim()
          .toLowerCase();
        if (!['image/png', 'image/jpeg'].includes(type))
          fail('Envie uma imagem JPEG ou PNG.', 415);
        const bytes = await boundedBytes(req, 4 * 1024 * 1024),
          dimensions = imageDimensions(bytes, type);
        if (
          !dimensions ||
          dimensions.some((n) => n < 32 || n > 8192) ||
          dimensions[0] * dimensions[1] > 24000000
        )
          fail('Imagem inválida. Use JPEG ou PNG de até 24 megapixels.');
        key = 'calendar-images/' + crypto.randomUUID();
        await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
      }
      const next = {
        ...r.data,
        imageKey: key,
        revision: r.data.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      try {
        const changed =
          store === '@organizer'
            ? await db
                .prepare(
                  'UPDATE calendar_organizer_events SET data=? WHERE id=? AND owner_id=? AND data=?',
                )
                .bind(JSON.stringify(next), id, uid, r.raw)
                .run()
            : await db
                .prepare(
                  "UPDATE store_records SET data=? WHERE store=? AND kind='calendar' AND id=? AND data=?",
                )
                .bind(JSON.stringify(next), store, id, r.raw)
                .run();
        if (!changed.meta.changes)
          fail('O evento mudou. Atualize e tente novamente.', 409);
      } catch (error) {
        if (key) await bucket.delete(key);
        throw error;
      }
      // Old objects are no longer addressable; only delete after the database commit.
      if (r.data.imageKey)
        try {
          await bucket.delete(r.data.imageKey);
        } catch {}
      return json({
        saved: true,
        revision: next.revision,
        imageUrl: key
          ? '/api/calendar/media?' + new URLSearchParams({ store, event: id })
          : null,
      });
    }
    if (!uid) fail('Entre na sua conta Avalon.', 401);
    if (path === 'checkins' && req.method === 'GET') {
      const store = url.searchParams.get('store'),
        id = url.searchParams.get('event'),
        r = await calendarRecord(db, store, id, uid);
      if (!r.managed)
        fail('Somente a organização responsável pode consultar a lista.', 403);
      const rows = await db
        .prepare(
          "SELECT name,created_at,confirmed_at FROM calendar_checkins WHERE scope=? AND event_id=? AND status='active' ORDER BY created_at,user_id LIMIT 2001",
        )
        .bind(store, id)
        .all();
      if (rows.results.length > 2000) fail('A lista excede o limite de consulta.', 413);
      return json({
        checkins: rows.results.map((c) => ({
          name: c.name,
          createdAt: c.created_at,
          confirmedAt: c.confirmed_at || null,
        })),
        total: rows.results.length,
      });
    }
    if (path !== 'checkin' || req.method !== 'POST') fail('Método não permitido.', 405);
    if (req.headers.get('origin') !== url.origin) fail('Origem inválida.', 403);
    const raw = await boundedBytes(req, 4000);
    let body;
    try {
      body = JSON.parse(new TextDecoder().decode(raw));
    } catch {
      fail('Solicitação inválida.');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body))
      fail('Dados inválidos.');
    const hasDeck = Object.hasOwn(body, 'deck');
    if (
      hasDeck &&
      (typeof body.deck !== 'string' ||
        body.deck.length > 100 ||
        /[\u0000-\u001f\u007f]/.test(body.deck) ||
        !Number.isSafeInteger(body.deckRevision) ||
        body.deckRevision < 0)
    )
      fail(
        'Informe um deck de até 100 caracteres e atualize a consulta antes de salvar.',
      );
    const deck = hasDeck ? body.deck.trim().normalize('NFC').replace(/\s+/g, ' ') : '';
    const { store, event: id, action } = body,
      r = await calendarRecord(db, store, id, uid);
    if (!visible(r)) fail('Evento indisponível.', 404);
    if (!['checkin', 'cancel'].includes(action)) fail('Ação inválida.');
    if (action === 'cancel') {
      await db
        .prepare(
          "UPDATE calendar_checkins SET status='cancelled',confirmed_at=NULL,confirmed_by=NULL WHERE scope=? AND event_id=? AND user_id=?",
        )
        .bind(store, id, uid)
        .run();
      return json({ checkedIn: false });
    }
    if (r.data.status !== 'published' || r.data.checkinEnabled === false)
      fail('Pré-check-in indisponível para este evento.', 409);
    if (Date.now() >= Date.parse(r.data.date + 'T' + r.data.time + ':00-03:00'))
      fail('O prazo de pré-check-in terminou.', 409);
    if (hasDeck && deck && r.data.type !== 'tournament')
      fail('Informe deck somente em anúncios de torneios.');
    const current = await db
      .prepare(
        'SELECT deck_revision FROM calendar_checkins WHERE scope=? AND event_id=? AND user_id=?',
      )
      .bind(store, id, uid)
      .first();
    if (hasDeck && body.deckRevision !== (current?.deck_revision || 0))
      fail('O deck mudou em outra aba. Atualize antes de salvar.', 409);
    const changed = await db
      .prepare(
        "INSERT INTO calendar_checkins(scope,event_id,user_id,name,status,created_at,deck,deck_revision) SELECT ?,?,?,?,'active',?,?,? WHERE " +
          recordExists(store) +
          " ON CONFLICT(scope,event_id,user_id) DO UPDATE SET name=excluded.name,confirmed_at=CASE WHEN status='active' THEN confirmed_at ELSE NULL END,confirmed_by=CASE WHEN status='active' THEN confirmed_by ELSE NULL END,status='active',deck=CASE WHEN ?=1 THEN excluded.deck ELSE calendar_checkins.deck END,deck_revision=deck_revision+? WHERE ?=0 OR deck_revision=?",
      )
      .bind(
        store,
        id,
        uid,
        (user.name || 'Jogador').slice(0, 120),
        new Date().toISOString(),
        deck,
        hasDeck ? 1 : 0,
        ...recordArgs(store, id, r.raw),
        hasDeck ? 1 : 0,
        hasDeck ? 1 : 0,
        hasDeck ? 1 : 0,
        body.deckRevision || 0,
      )
      .run();
    if (!changed.meta.changes) fail('O evento mudou. Atualize antes de continuar.', 409);
    return json({ checkedIn: true });
  } catch (error) {
    return json(
      {
        error: error.status ? error.message : 'Não foi possível concluir a solicitação.',
      },
      error.status || 500,
    );
  }
}
