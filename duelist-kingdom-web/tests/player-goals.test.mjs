import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFixture } from './helpers/calendar-fixture.mjs';
import {
  monthSeries,
  goalProgress,
  trendMarkup,
} from '../public/performance-visuals.mjs';

test('Metas: conta própria, jogo, persistência, revisões, limites, origem e placares preservados', async () => {
  const f = await calendarFixture();
  try {
    const q = '/api/player-goals?game=pokemon',
      player = f.accounts.player,
      other = f.accounts.other;
    const read = async (actor = player) => {
      const r = await f.call(q, { actor });
      assert.equal(r.status, 200);
      return r.json();
    };
    let g = await read();
    assert.equal(g.top4Target, 10);
    assert.equal(g.winRateTarget, 60);
    assert.equal(g.revision, 0);
    assert.equal(
      f.sqlite.prepare('SELECT count(*) n FROM player_performance_goals').get().n,
      0,
    );
    const before = f.sqlite.prepare('SELECT * FROM tournaments').all();
    const body = { game: 'pokemon', top4Target: 12, winRateTarget: 75, revision: 0 };
    const put = (b = body, actor = player, options = {}) =>
      f.call('/api/player-goals', { actor, method: 'PUT', body: b, ...options });
    assert.equal((await put()).status, 200);
    g = await read();
    assert.equal(g.top4Target, 12);
    assert.equal(g.winRateTarget, 75);
    assert.equal(g.revision, 1);
    assert.equal((await read(other)).top4Target, 10);
    assert.equal(
      (await (await f.call('/api/player-goals?game=magic', { actor: player })).json())
        .top4Target,
      10,
    );
    assert.equal((await put()).status, 409);
    assert.equal((await put({ ...body, revision: 1, top4Target: 6 })).status, 200);
    assert.equal((await read()).top4Target, 6);
    for (const change of [
      { top4Target: 0 },
      { top4Target: 1001 },
      { winRateTarget: 101 },
      { winRateTarget: 0 },
      { winRateTarget: 60.5 },
      { revision: -1 },
      { game: 'invalid' },
      { user: other.user.id },
    ])
      assert.equal((await put({ ...body, ...change })).status, 400);
    assert.equal(
      (
        await put({ ...body, revision: 2 }, player, {
          requestOrigin: 'https://outro.test',
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await put({ ...body, revision: 2 }, other, {
          headers: { 'x-avalon-account': player.user.id },
        })
      ).status,
      409,
    );
    assert.equal((await f.call(q)).status, 401);
    assert.equal(
      (await f.call(q, { headers: { 'oai-authenticated-user-id': player.user.id } }))
        .status,
      401,
    );
    assert.equal((await f.call(q + '&user=other', { actor: player })).status, 400);
    assert.deepEqual(f.sqlite.prepare('SELECT * FROM tournaments').all(), before);
  } finally {
    f.sqlite.close();
  }
});
test('Gráfico: média ponderada, 0% real, meses sem partidas, 12 meses, lacunas e tabela acessível', () => {
  const e = (date, played, wins) => ({
    date,
    stats: { played, wins },
    placement: { top4: true },
  });
  const events = [
    e('2026-01-08', 1, 1),
    e('2026-01-22', 9, 0),
    e('2026-03-08', 3, 0),
    e('2026-04-08', 0, 0),
  ];
  const s = monthSeries(events, '2026-01', '2026-04');
  assert.deepEqual(
    s.map((m) => [m.played, m.rate]),
    [
      [10, 10],
      [0, null],
      [3, 0],
      [0, null],
    ],
  );
  const h = trendMarkup(s, 320);
  assert.ok(h.includes('Sem partidas'));
  assert.ok(h.includes('<caption>'));
  assert.ok(h.includes('tabindex="0"'));
  assert.ok(!h.includes('polyline'));
  assert.ok(!h.includes('NaN'));
  assert.equal(monthSeries([], '2026-01', '2026-12').length, 12);
  assert.equal(monthSeries([], '2026-06', '2026-01').length, 0);
  assert.ok(trendMarkup(monthSeries([], '2026-01', '2026-03')).includes('aparecerá'));
  assert.equal(
    (
      trendMarkup(
        monthSeries([e('2026-01-01', 2, 1), e('2026-02-01', 4, 3)], '2026-01', '2026-02'),
      ).match(/<polyline/g) || []
    ).length,
    1,
  );
});
test('Progresso: conta Top 4 confirmado, limita a barra, distingue sem partidas de zero e usa valor exato', () => {
  const g = { top4Target: 2, winRateTarget: 60 };
  assert.deepEqual(goalProgress([], g), {
    top4: 0,
    played: 0,
    rate: null,
    top4Percent: 0,
    ratePercent: 0,
    top4Done: false,
    rateDone: false,
  });
  const p = goalProgress(
    [
      { stats: { played: 5, wins: 4 }, placement: { top4: true } },
      { stats: { played: 1, wins: 0 }, placement: { top4: true } },
    ],
    g,
  );
  assert.equal(p.top4Percent, 100);
  assert.equal(p.ratePercent, 100);
  assert.equal(p.top4Done, true);
  assert.equal(p.rateDone, true);
  const z = goalProgress(
    [{ stats: { played: 1, wins: 0 }, placement: { top4: false } }],
    g,
  );
  assert.equal(z.rate, 0);
  assert.equal(z.rateDone, false);
  const boundary = goalProgress([{ stats: { played: 10000, wins: 5999 } }], g);
  assert.equal(boundary.rate, 60);
  assert.equal(boundary.rateDone, false);
  assert.ok(boundary.ratePercent < 100);
});
