import { boundedBytes } from './player-profile-media.mjs';
const json = (v, status = 200) =>
  Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (m, status = 400) => {
  throw Object.assign(Error(m), { status });
};
const now = () => new Date().toISOString();
const hash = async (value) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    ),
  ]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('');
async function body(req) {
  let value;
  try {
    value = JSON.parse(new TextDecoder().decode(await boundedBytes(req, 8000)));
  } catch (error) {
    fail(
      error.status === 413 ? 'Solicitação muito grande.' : 'Dados inválidos.',
      error.status || 400,
    );
  }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    fail('Dados inválidos.');
  return value;
}
async function manage(db, store, user) {
  if (typeof store !== 'string' || !store || store.length > 200) fail('Loja inválida.');
  const m = await db
    .prepare(
      'SELECT m.role FROM store_members m JOIN avalon_user u ON u.id=m.user WHERE m.store=? AND m.user=?',
    )
    .bind(store, user)
    .first();
  if (!m || !['owner', 'staff'].includes(m.role))
    fail('A conta precisa administrar esta loja.', 403);
  const s = await db.prepare('SELECT data FROM stores WHERE id=?').bind(store).first();
  if (!s) fail('Loja não encontrada.', 404);
  return { id: store, name: JSON.parse(s.data).name };
}
async function device(db, req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!/^avd_[a-f0-9]{64}$/.test(token))
    fail('Conecte o aplicativo à sua conta Avalon.', 401);
  const r = await db
    .prepare('SELECT * FROM desktop_connections WHERE token_hash=?')
    .bind(await hash(token))
    .first();
  if (!r || r.state === 'revoked' || r.expires_at <= now())
    fail('A conexão expirou ou foi revogada. Conecte novamente.', 401);
  return r;
}
export async function desktopDevice(db, req, path) {
  try {
    const url = new URL(req.url);
    if (req.method !== 'GET' && req.headers.get('origin') !== url.origin)
      fail('Origem inválida.', 403);
    if (path === 'start' && req.method === 'POST') {
      const b = await body(req);
      if (
        typeof b.deviceName !== 'string' ||
        !b.deviceName.trim() ||
        b.deviceName.length > 100
      )
        fail('Nome do computador inválido.');
      await db
        .prepare("DELETE FROM desktop_connections WHERE state='pending' AND expires_at<?")
        .bind(now())
        .run();
      const count = await db
        .prepare("SELECT count(*) n FROM desktop_connections WHERE state='pending'")
        .first();
      if (count.n >= 1000) fail('Muitas conexões pendentes. Tente mais tarde.', 429);
      const id = crypto.randomUUID(),
        token =
          'avd_' +
          crypto.randomUUID().replaceAll('-', '') +
          crypto.randomUUID().replaceAll('-', ''),
        expiresAt = new Date(Date.now() + 10 * 60000).toISOString();
      await db
        .prepare(
          "INSERT INTO desktop_connections(id,token_hash,device_name,state,expires_at,created_at) VALUES(?,?,?,'pending',?,?)",
        )
        .bind(id, await hash(token), b.deviceName.trim(), expiresAt, now())
        .run();
      return json({
        id,
        token,
        expiresAt,
        approvalUrl: url.origin + '/conectar-windows?id=' + encodeURIComponent(id),
      });
    }
    const r = await device(db, req);
    if (path === 'poll' && req.method === 'POST') {
      if (r.state === 'pending')
        return json({ state: 'pending', expiresAt: r.expires_at });
      const store = await manage(db, r.store_id, r.user_id),
        u = await db
          .prepare('SELECT name FROM avalon_user WHERE id=?')
          .bind(r.user_id)
          .first();
      return json({
        state: 'active',
        store,
        accountName: u?.name || 'Conta Avalon',
        expiresAt: r.expires_at,
      });
    }
    if (path === 'revoke' && req.method === 'POST') {
      await db
        .prepare("UPDATE desktop_connections SET state='revoked' WHERE id=?")
        .bind(r.id)
        .run();
      return json({ revoked: true });
    }
    if (r.state !== 'active') fail('Autorize a conexão pelo site primeiro.', 403);
    const store = await manage(db, r.store_id, r.user_id);
    if (url.searchParams.has('store'))
      fail('A conexão só pode usar a loja autorizada.', 403);
    if (path === 'events' && req.method === 'GET') {
      const month = url.searchParams.get('month') || now().slice(0, 7);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail('Mês inválido.');
      const rows = await db
        .prepare(
          "SELECT id,data FROM store_records WHERE store=? AND kind='calendar' AND json_extract(data,'$.date')>=? AND json_extract(data,'$.date')<=? ORDER BY json_extract(data,'$.date'),json_extract(data,'$.time'),id LIMIT 1001",
        )
        .bind(store.id, month + '-01', month + '-31')
        .all();
      if (rows.results.length > 1000) fail('Muitos eventos para este mês.', 413);
      const checks = await db
        .prepare(
          "SELECT c.* FROM calendar_checkins c JOIN store_records e ON e.store=c.scope AND e.id=c.event_id AND e.kind='calendar' WHERE c.scope=? AND c.status='active' AND json_extract(e.data,'$.date')>=? AND json_extract(e.data,'$.date')<=? ORDER BY c.created_at,c.user_id LIMIT 5001",
        )
        .bind(store.id, month + '-01', month + '-31')
        .all();
      if (checks.results.length > 5000) fail('Muitos pré-check-ins para este mês.', 413);
      const links = await db
        .prepare(
          'SELECT user_id,ranking_id FROM avalon_player_links WHERE store=? UNION SELECT user AS user_id,ranking_id FROM registrations WHERE store=?',
        )
        .bind(store.id, store.id)
        .all();
      return json({
        store,
        events: rows.results.map((row) => {
          const e = JSON.parse(row.data);
          return {
            id: row.id,
            title: e.title,
            date: e.date,
            time: e.time,
            game: e.game,
            status: e.status,
            checkins: checks.results
              .filter((c) => c.event_id === row.id)
              .map((c) => {
                const canonical =
                  'DK-' +
                  c.user_id
                    .replace(/[^A-Za-z0-9]/g, '')
                    .toUpperCase()
                    .slice(0, 32);
                const ids = [
                  ...new Set(
                    links.results
                      .filter((l) => l.user_id === c.user_id)
                      .map((l) => l.ranking_id.trim().toUpperCase()),
                  ),
                ];
                return {
                  accountId: c.user_id,
                  name: c.name,
                  rankingId: ids.length === 1 ? ids[0] : canonical,
                  rankingIds: [...new Set([canonical, ...ids])],
                  createdAt: c.created_at,
                  confirmedAt: c.confirmed_at || null,
                };
              }),
          };
        }),
      });
    }
    if (path === 'confirm' && req.method === 'POST') {
      const b = await body(req);
      if (
        typeof b.event !== 'string' ||
        b.event.length > 100 ||
        !Array.isArray(b.accounts) ||
        !b.accounts.length ||
        b.accounts.length > 100 ||
        new Set(b.accounts).size !== b.accounts.length ||
        b.accounts.some((a) => typeof a !== 'string' || a.length > 100)
      )
        fail('Selecione os jogadores.');
      const event = await db
        .prepare(
          "SELECT data FROM store_records WHERE store=? AND kind='calendar' AND id=?",
        )
        .bind(store.id, b.event)
        .first();
      if (!event || JSON.parse(event.data).status !== 'published')
        fail('O evento não está publicado ou foi cancelado.', 409);
      const accountsJson = JSON.stringify(b.accounts);
      const changed = await db
        .prepare(
          "UPDATE calendar_checkins SET confirmed_at=coalesce(confirmed_at,?),confirmed_by=coalesce(confirmed_by,?) WHERE scope=? AND event_id=? AND status='active' AND user_id IN (SELECT value FROM json_each(?)) AND (SELECT count(*) FROM calendar_checkins WHERE scope=? AND event_id=? AND status='active' AND user_id IN (SELECT value FROM json_each(?)))=? AND EXISTS(SELECT 1 FROM store_records WHERE store=? AND kind='calendar' AND id=? AND data=?)",
        )
        .bind(
          now(),
          r.user_id,
          store.id,
          b.event,
          accountsJson,
          store.id,
          b.event,
          accountsJson,
          b.accounts.length,
          store.id,
          b.event,
          event.data,
        )
        .run();
      if (changed.meta.changes !== b.accounts.length)
        fail('Um pré-check-in foi cancelado ou o evento mudou. Atualize a lista.', 409);
      return json({ confirmed: b.accounts.length });
    }
    fail('Operação não disponível para esta conexão.', 404);
  } catch (e) {
    return json(
      { error: e.status ? e.message : 'Não foi possível sincronizar os pré-check-ins.' },
      e.status || 500,
    );
  }
}
export async function desktopConnections(db, req, user) {
  try {
    const url = new URL(req.url),
      uid = user.id;
    if (req.method === 'GET') {
      const stores = await db
        .prepare(
          "SELECT s.id,s.data FROM stores s JOIN store_members m ON m.store=s.id WHERE m.user=? AND m.role IN ('owner','staff') ORDER BY s.id",
        )
        .bind(uid)
        .all();
      const rows = await db
        .prepare(
          "SELECT id,device_name,store_id,expires_at FROM desktop_connections WHERE user_id=? AND state='active' ORDER BY created_at DESC LIMIT 100",
        )
        .bind(uid)
        .all();
      let pending = null;
      const id = url.searchParams.get('id');
      if (id) {
        const r = await db
          .prepare(
            "SELECT id,device_name,expires_at FROM desktop_connections WHERE id=? AND state='pending' AND expires_at>?",
          )
          .bind(id, now())
          .first();
        if (r) pending = { id: r.id, deviceName: r.device_name, expiresAt: r.expires_at };
      }
      return json({
        pending,
        stores: stores.results.map((s) => ({ id: s.id, name: JSON.parse(s.data).name })),
        connections: rows.results.map((r) => ({
          id: r.id,
          deviceName: r.device_name,
          storeId: r.store_id,
          expiresAt: r.expires_at,
        })),
      });
    }
    if (req.method !== 'POST') fail('Método não permitido.', 405);
    if (req.headers.get('origin') !== url.origin) fail('Origem inválida.', 403);
    const b = await body(req);
    if (typeof b.id !== 'string' || b.id.length > 100) fail('Conexão inválida.');
    if (b.action === 'revoke') {
      const result = await db
        .prepare(
          "UPDATE desktop_connections SET state='revoked' WHERE id=? AND user_id=?",
        )
        .bind(b.id, uid)
        .run();
      if (!result.meta.changes) fail('Conexão não encontrada.', 404);
      return json({ revoked: true });
    }
    if (b.action !== 'approve') fail('Ação inválida.');
    await manage(db, b.store, uid);
    const result = await db
      .prepare(
        "UPDATE desktop_connections SET state='active',user_id=?,store_id=?,expires_at=? WHERE id=? AND state='pending' AND expires_at>?",
      )
      .bind(uid, b.store, new Date(Date.now() + 30 * 86400000).toISOString(), b.id, now())
      .run();
    if (!result.meta.changes) fail('A solicitação expirou ou já foi usada.', 409);
    return json({ approved: true });
  } catch (e) {
    return json(
      { error: e.status ? e.message : 'Não foi possível configurar a conexão.' },
      e.status || 500,
    );
  }
}
