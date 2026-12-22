// Somente leitura: reutiliza classificadores sem mudar pontos ou desempates.
import '../public/standings.js';
import { isSwiss, swissStandings } from './swiss-core.mjs';
import { hasCut, swissComplete, validateCut, cutMatches, cutWinner } from './top-cut.mjs';

export function finalPlacement(event, playerId) {
  const unknown = { from: null, to: null, top4: false };
  try {
    if (
      event.status !== 'done' ||
      !event.players?.some((p) => p.id === playerId) ||
      !Number.isInteger(event.rounds) ||
      event.rounds < 1 ||
      !swissComplete(event)
    )
      return unknown;
    const ids = new Set(event.players.map((p) => p.id));
    if (ids.size !== event.players.length) return unknown;
    const tables = new Set();
    for (const m of event.matches) {
      const key = JSON.stringify([m.phase || 'swiss', m.round, m.table]);
      if (
        tables.has(key) ||
        m.inProgress ||
        !Number.isInteger(m.round) ||
        !Number.isInteger(m.table) ||
        !['a', 'b', 'draw', 'double', 'bye', 'void'].includes(m.result)
      )
        return unknown;
      tables.add(key);
      if (
        m.phase !== 'cut' &&
        (m.round < 1 ||
          m.round > event.rounds ||
          !ids.has(m.a) ||
          (m.b !== null && !ids.has(m.b)) ||
          m.a === m.b ||
          (m.result === 'bye' ? m.b !== null : m.b === null) ||
          m.result === 'void')
      )
        return unknown;
    }
    for (const round of new Set(
      event.matches.filter((m) => m.phase !== 'cut').map((m) => m.round),
    )) {
      const people = event.matches
        .filter((m) => m.phase !== 'cut' && m.round === round)
        .flatMap((m) => (m.b === null ? [m.a] : [m.a, m.b]));
      if (people.length !== ids.size || new Set(people).size !== ids.size) return unknown;
    }
    if (hasCut(event)) validateCut(event);
    const finish = (from, to) => ({ from, to, top4: to <= 4 });
    const cut = cutMatches(event);
    if (hasCut(event) && event.cutPlan?.size) {
      if (cut.some((m) => !['a', 'b', 'double', 'bye', 'void'].includes(m.result)))
        return unknown;
      if (event.cutSeeds.includes(playerId)) {
        // Eliminados na mesma fase mantêm uma faixa, sem desempate inventado.
        for (const m of [...cut].sort((a, b) => a.round - b.round)) {
          if (m.a !== playerId && m.b !== playerId) continue;
          if (cutWinner(m) === playerId) continue;
          const remaining = event.cutPlan.size / 2 ** (m.round - event.rounds - 1);
          return finish(remaining / 2 + 1, remaining);
        }
        const final = cut.find(
          (m) => m.round === event.rounds + Math.log2(event.cutPlan.size),
        );
        return final && cutWinner(final) === playerId ? finish(1, 1) : unknown;
      }
    } else if (cut.length || event.cutSeeds) return unknown;
    const rows = isSwiss(event)
      ? swissStandings(event)
      : globalThis.calculateStandings(event);
    const excluded = new Set(hasCut(event) ? event.cutSeeds || [] : []);
    const remaining = rows.filter((p) => !excluded.has(p.id));
    const index = remaining.findIndex((p) => p.id === playerId);
    if (index < 0) return unknown;
    const group = remaining.filter((p) => p.key === remaining[index].key);
    const resolved = !remaining[index].tied;
    const first = resolved
      ? index
      : remaining.findIndex((p) => p.key === remaining[index].key);
    return finish(
      excluded.size + first + 1,
      excluded.size + first + (resolved ? 1 : group.length),
    );
  } catch {
    return unknown;
  }
}
