import { GAMES, gameOf, matchPoints } from './swiss-core.mjs';
import { finalPlacement } from './player-placement.mjs';

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const canonicalId = (user) =>
  'DK-' +
  user
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 32);
const normalizeId = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : '');
const identityLinks = `(SELECT store,user_id,ranking_id FROM avalon_player_links
 UNION ALL SELECT user_id AS store,user_id,ranking_id FROM player_personal_links)`;
// A inscrição vale para seu evento; um vínculo confirmado pela loja vale para a loja.
const participation = `EXISTS (SELECT 1 FROM json_each(t.data,'$.players') p WHERE
 upper(trim(json_extract(p.value,'$.rankingId')))=? OR
 EXISTS(SELECT 1 FROM ${identityLinks} l WHERE l.store=t.owner_id AND l.user_id=? AND l.ranking_id=upper(trim(json_extract(p.value,'$.rankingId')))) OR
 EXISTS(SELECT 1 FROM registrations r WHERE r.store=t.owner_id AND r.event=t.id AND r.user=? AND r.ranking_id=upper(trim(json_extract(p.value,'$.rankingId')))))`;

function personalEvent(row) {
  const e = JSON.parse(row.data),
    ids = new Set(JSON.parse(row.linked_ids).map(normalizeId));
  const players = e.players.filter((p) => ids.has(normalizeId(p.rankingId)));
  // Nunca some dois cadastros com identidades ambíguas no mesmo evento.
  if (players.length !== 1) return null;
  const player = players[0],
    people = new Map(e.players.map((p) => [p.id, p])),
    seen = new Set();
  const stats = {
    played: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    doubleLosses: 0,
    byes: 0,
    pending: 0,
    swissPoints: 0,
  };
  const matches = [];
  for (const m of e.matches || []) {
    if (m.a !== player.id && m.b !== player.id) continue;
    const key = JSON.stringify([m.phase || 'swiss', m.round, m.table]);
    if (seen.has(key)) continue;
    seen.add(key);
    if (m.result === 'void') continue;
    if (m.inProgress || !['a', 'b', 'draw', 'double', 'bye'].includes(m.result)) {
      stats.pending++;
      continue;
    }
    if (m.result === 'bye' && m.a === player.id && m.b === null) {
      stats.byes++;
      if (m.phase !== 'cut') stats.swissPoints += matchPoints(e, m, player.id);
      continue;
    }
    const other = people.get(m.a === player.id ? m.b : m.a);
    if (!other || other.id === player.id || m.result === 'bye') continue;
    const outcome =
      m.result === 'double'
        ? 'doubleLosses'
        : m.result === 'draw'
          ? 'draws'
          : m.result === (m.a === player.id ? 'a' : 'b')
            ? 'wins'
            : 'losses';
    stats.played++;
    stats[outcome]++;
    if (m.phase !== 'cut') stats.swissPoints += matchPoints(e, m, player.id);
    matches.push({
      round: m.round,
      table: m.table,
      phase: m.phase === 'cut' ? 'cut' : 'swiss',
      opponent: other.name,
      outcome,
    });
  }
  const checkin = JSON.parse(row.checkin_deck || '{"deck":"","matches":0}');
  const note = row.note_data
    ? {
        ...JSON.parse(row.note_data),
        revision: row.note_revision,
        updatedAt: row.note_updated,
        eventRevision: row.note_event_revision,
        resultsChanged: row.note_event_revision !== row.revision,
      }
    : {
        deck: checkin.deck || '',
        goal: '',
        learning: '',
        revision: 0,
        updatedAt: null,
        eventRevision: row.revision,
        resultsChanged: false,
      };
  return {
    scope: row.owner_id,
    id: row.id,
    name: e.name,
    date: e.date,
    game: gameOf(e),
    format: e.format || '',
    sourceName: row.store_data
      ? JSON.parse(row.store_data).name
      : row.owner_id.startsWith('organizer:')
        ? 'Organizador independente'
        : 'Espaço pessoal',
    eventRevision: row.revision,
    placement: finalPlacement(e, player.id),
    deckSource: row.note_data ? 'diary' : checkin.deck ? 'checkin' : 'none',
    deckAmbiguous: !row.note_data && checkin.matches > 1,
    stats,
    matches,
    note,
  };
}
const emptyStats = () => ({
  events: 0,
  played: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  doubleLosses: 0,
  byes: 0,
  pending: 0,
});
function addStats(target, event) {
  target.events++;
  for (const k of [
    'played',
    'wins',
    'losses',
    'draws',
    'doubleLosses',
    'byes',
    'pending',
  ])
    target[k] += event.stats[k];
  target.winRate = target.played
    ? Math.round((target.wins / target.played) * 1000) / 10
    : null;
}
export function performanceSummary(events) {
  const totals = emptyStats(),
    months = new Map(),
    decks = new Map();
  for (const e of events) {
    addStats(totals, e);
    const month = e.date.slice(0, 7);
    if (!months.has(month)) months.set(month, { month, ...emptyStats() });
    addStats(months.get(month), e);
    if (e.note.deck) {
      const key = e.note.deck
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('pt-BR');
      if (!decks.has(key)) decks.set(key, { name: e.note.deck, ...emptyStats() });
      addStats(decks.get(key), e);
    }
  }
  const confirmed = events.filter((e) => Number.isInteger(e.placement?.from));
  totals.top4 = confirmed.filter((e) => e.placement.top4).length;
  totals.placementUnknown = events.length - confirmed.length;
  totals.bestPlacement =
    confirmed.map((e) => e.placement).sort((a, b) => a.from - b.from || a.to - b.to)[0] ||
    null;
  return {
    totals,
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    decks: [...decks.values()].sort(
      (a, b) => b.events - a.events || a.name.localeCompare(b.name),
    ),
    quality: {
      withDeck: events.filter((e) => e.note.deck).length,
      withLearning: events.filter((e) => e.note.learning).length,
      changed: events.filter((e) => e.note.resultsChanged).length,
    },
  };
}
const select = `SELECT t.owner_id,t.id,t.data,t.revision,s.data AS store_data,
 (SELECT json_group_array(ranking_id) FROM (
 SELECT ? AS ranking_id UNION SELECT ranking_id FROM ${identityLinks} WHERE store=t.owner_id AND user_id=?
 UNION SELECT ranking_id FROM registrations WHERE store=t.owner_id AND event=t.id AND user=?)) AS linked_ids,
 n.data AS note_data,n.revision AS note_revision,n.updated_at AS note_updated,n.event_revision AS note_event_revision,
 (SELECT json_object('deck',CASE WHEN count(*)=1 THEN max(deck) ELSE '' END,'matches',count(*)) FROM (
 SELECT c.deck FROM calendar_checkins c JOIN store_records r ON r.store=c.scope AND r.id=c.event_id AND r.kind='calendar'
 WHERE c.user_id=? AND c.status='active' AND c.scope=t.owner_id AND json_extract(r.data,'$.tournamentId')=t.id
 AND json_extract(r.data,'$.game')=coalesce(json_extract(t.data,'$.game'),'yugioh') AND json_extract(r.data,'$.date')=t.event_date
 UNION ALL SELECT c.deck FROM calendar_checkins c JOIN calendar_organizer_events o ON c.scope='@organizer' AND o.id=c.event_id
 WHERE c.user_id=? AND c.status='active' AND t.owner_id='organizer:'||o.owner_id AND json_extract(o.data,'$.tournamentId')=t.id
 AND json_extract(o.data,'$.game')=coalesce(json_extract(t.data,'$.game'),'yugioh') AND json_extract(o.data,'$.date')=t.event_date
 )) AS checkin_deck
 FROM tournaments t LEFT JOIN stores s ON s.id=t.owner_id
 LEFT JOIN player_tournament_notes n ON n.scope=t.owner_id AND n.event_id=t.id AND n.user_id=?`;

export async function playerPerformance(db, req) {
  try {
    const user = req.headers.get('oai-authenticated-user-id');
    if (!user) fail('Entre com sua conta Avalon.', 401);
    const url = new URL(req.url),
      canonical = canonicalId(user),
      args = [canonical, user, user, user, user, user];
    if (req.method === 'GET') {
      const from = url.searchParams.get('from') || '',
        to = url.searchParams.get('to') || '',
        game = url.searchParams.get('game') || 'yugioh';
      const validMonth = (v) => /^(20\d{2})-(0[1-9]|1[0-2])$/.test(v);
      if (
        !validMonth(from) ||
        !validMonth(to) ||
        from > to ||
        (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
          Number(to.slice(5)) -
          Number(from.slice(5)) >
          11 ||
        !Object.hasOwn(GAMES, game)
      )
        fail('Escolha um jogo e um período de até 12 meses.');
      if ([...url.searchParams.keys()].some((k) => !['from', 'to', 'game'].includes(k)))
        fail('Filtros não permitidos.');
      const budget = await db
        .prepare(
          `SELECT count(*) AS total,coalesce(sum(length(t.data)),0) AS bytes FROM tournaments t
        WHERE t.status='done' AND t.event_date BETWEEN ? AND ? AND coalesce(json_extract(t.data,'$.game'),'yugioh')=? AND ${participation}`,
        )
        .bind(from + '-01', to + '-31', game, canonical, user, user)
        .first();
      if (budget.total > 500 || budget.bytes > 10000000)
        fail('Muitos dados no período. Reduza os meses da consulta.', 413);
      const rows = await db
        .prepare(
          `${select} WHERE t.status='done' AND t.event_date BETWEEN ? AND ?
        AND coalesce(json_extract(t.data,'$.game'),'yugioh')=? AND ${participation}
        ORDER BY t.event_date DESC,t.owner_id,t.id LIMIT 501`,
        )
        .bind(...args, from + '-01', to + '-31', game, canonical, user, user)
        .all();
      if (rows.results.length > 500)
        fail('Muitos torneios. Reduza o período da consulta.', 413);
      const events = rows.results.map(personalEvent),
        ambiguous = events.filter((e) => !e).length,
        safe = events.filter(Boolean);
      return json({
        accountId: user,
        from,
        to,
        game,
        events: safe,
        ...performanceSummary(safe),
        ambiguous,
      });
    }
    if (req.method !== 'PUT') return json({ error: 'Método não permitido.' }, 405);
    if (req.headers.get('origin') !== url.origin) fail('Origem inválida.', 403);
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > 12000)
      fail('Anotação grande demais.', 413);
    let b;
    try {
      b = JSON.parse(raw);
    } catch {
      fail('Dados inválidos.');
    }
    if (
      !b ||
      typeof b !== 'object' ||
      Array.isArray(b) ||
      Object.keys(b).some(
        (k) =>
          ![
            'scope',
            'event',
            'revision',
            'eventRevision',
            'deck',
            'goal',
            'learning',
          ].includes(k),
      )
    )
      fail('Campos não permitidos.');
    if (
      typeof b.scope !== 'string' ||
      b.scope.length < 1 ||
      b.scope.length > 200 ||
      typeof b.event !== 'string' ||
      b.event.length < 1 ||
      b.event.length > 100 ||
      !Number.isSafeInteger(b.revision) ||
      b.revision < 0 ||
      !Number.isSafeInteger(b.eventRevision) ||
      b.eventRevision < 1
    )
      fail('Torneio ou revisão inválida.');
    const note = {};
    for (const [k, max] of [
      ['deck', 100],
      ['goal', 300],
      ['learning', 1500],
    ]) {
      if (
        typeof b[k] !== 'string' ||
        b[k].length > max ||
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(b[k])
      )
        fail('Confira os limites das anotações.');
      note[k] = b[k].trim().normalize('NFC');
    }
    const row = await db
      .prepare(
        `${select} WHERE t.owner_id=? AND t.id=? AND t.status='done' AND ${participation}`,
      )
      .bind(...args, b.scope, b.event, canonical, user, user)
      .first();
    if (!row) fail('Torneio não encontrado para sua conta.', 404);
    if (!personalEvent(row))
      fail('A loja precisa conferir o vínculo deste jogador antes de salvar.', 409);
    if (row.revision !== b.eventRevision)
      fail('Os resultados foram atualizados. Recarregue antes de salvar.', 409);
    const now = new Date().toISOString();
    // Revalida a participação e a revisão oficial na mesma gravação; CAS evita sobrescrever outra aba.
    const result = await db
      .prepare(
        `INSERT INTO player_tournament_notes(user_id,scope,event_id,data,revision,event_revision,updated_at)
      SELECT ?,t.owner_id,t.id,?,1,t.revision,? FROM tournaments t WHERE t.owner_id=? AND t.id=? AND t.status='done' AND t.revision=? AND ${participation}
      AND (?=0 OR EXISTS(SELECT 1 FROM player_tournament_notes n WHERE n.user_id=? AND n.scope=t.owner_id AND n.event_id=t.id AND n.revision=?))
      ON CONFLICT(user_id,scope,event_id) DO UPDATE SET data=excluded.data,revision=player_tournament_notes.revision+1,event_revision=excluded.event_revision,updated_at=excluded.updated_at
      WHERE player_tournament_notes.revision=? RETURNING revision`,
      )
      .bind(
        user,
        JSON.stringify(note),
        now,
        b.scope,
        b.event,
        b.eventRevision,
        canonical,
        user,
        user,
        b.revision,
        user,
        b.revision,
        b.revision,
      )
      .first();
    if (!result)
      fail(
        'Dados alterados em outra aba ou pela organização. Recarregue antes de salvar.',
        409,
      );
    return json({
      ok: true,
      note: {
        ...note,
        revision: result.revision,
        eventRevision: b.eventRevision,
        updatedAt: now,
        resultsChanged: false,
      },
    });
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    console.error('player-performance:', e.name);
    return json(
      { error: 'Não foi possível carregar ou salvar seu desempenho. Tente novamente.' },
      500,
    );
  }
}
