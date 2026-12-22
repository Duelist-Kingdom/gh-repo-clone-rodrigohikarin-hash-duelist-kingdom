import { escapeOptionalHtml as esc } from './ui/dom.js';
export function monthSeries(events, from, to) {
  if (
    !/^20\d{2}-(0[1-9]|1[0-2])$/.test(from) ||
    !/^20\d{2}-(0[1-9]|1[0-2])$/.test(to) ||
    from > to
  )
    return [];
  const result = [];
  let [year, month] = from.split('-').map(Number);
  while (result.length < 12) {
    const key = year + '-' + String(month).padStart(2, '0');
    if (key > to) break;
    const items = events.filter((e) => e.date.slice(0, 7) === key),
      played = items.reduce((n, e) => n + e.stats.played, 0),
      wins = items.reduce((n, e) => n + e.stats.wins, 0);
    result.push({
      month: key,
      events: items.length,
      played,
      wins,
      rate: played ? Math.round((wins / played) * 1000) / 10 : null,
    });
    if (++month === 13) {
      year++;
      month = 1;
    }
  }
  return result;
}
export function goalProgress(events, goals) {
  const top4 = events.filter((e) => e.placement?.top4 === true).length;
  const played = events.reduce((n, e) => n + e.stats.played, 0),
    wins = events.reduce((n, e) => n + e.stats.wins, 0);
  const rate = played ? Math.round((wins / played) * 1000) / 10 : null;
  return {
    top4,
    played,
    rate,
    top4Percent: Math.min(100, (top4 / goals.top4Target) * 100),
    ratePercent: played
      ? Math.min(100, (((wins / played) * 100) / goals.winRateTarget) * 100)
      : 0,
    top4Done: top4 >= goals.top4Target,
    rateDone: played > 0 && wins * 100 >= goals.winRateTarget * played,
  };
}
const percent = (v) =>
  v === null
    ? 'Sem partidas'
    : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v) + '%';
const label = (m) => m.slice(5) + '/' + m.slice(0, 4);
export function trendMarkup(series, width = 700) {
  if (!series.some((m) => m.played))
    return '<p class="perf-empty-chart">Seu gráfico aparecerá quando houver partidas disputadas no período.</p>';
  const w = Math.max(200, Math.min(1200, Math.round(width))),
    h = 270,
    left = 45,
    right = 22,
    top = 28,
    bottom = 50,
    plotW = w - left - right,
    plotH = h - top - bottom;
  const x = (i) =>
      series.length === 1 ? left + plotW / 2 : left + (plotW * i) / (series.length - 1),
    y = (r) => top + plotH * (1 - r / 100);
  const every = Math.max(
    1,
    Math.ceil(series.length / Math.max(2, Math.floor(plotW / 68))),
  );
  const grids = [0, 25, 50, 75, 100]
    .map(
      (r) =>
        `<g class="perf-chart-grid"><line x1="${left}" x2="${w - right}" y1="${y(r)}" y2="${y(r)}"/><text x="${left - 8}" y="${y(r) + 5}" text-anchor="end">${r}%</text></g>`,
    )
    .join('');
  let paths = '',
    segment = [];
  const flush = () => {
    if (segment.length > 1)
      paths += `<polyline class="perf-chart-line" points="${segment.join(' ')}"/>`;
    segment = [];
  };
  series.forEach((m, i) => {
    if (m.rate === null) flush();
    else segment.push(`${x(i)},${y(m.rate)}`);
  });
  flush();
  const points = series
    .map((m, i) =>
      m.rate === null
        ? ''
        : `<circle class="perf-chart-point" cx="${x(i)}" cy="${y(m.rate)}" r="5" tabindex="0" role="img" aria-label="${label(m.month)}: ${percent(m.rate)}, ${m.wins} vitórias em ${m.played} partidas"><title>${label(m.month)} · ${percent(m.rate)} · ${m.played} partidas</title></circle>`,
    )
    .join('');
  const ticks = series
    .map((m, i) =>
      i % every === 0 ||
      (i === series.length - 1 && (series.length - 1) % every > Math.floor(every / 2))
        ? `<text class="perf-chart-label" x="${x(i)}" y="${h - 15}" text-anchor="${i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}">${label(m.month)}</text>`
        : '',
    )
    .join('');
  return `<svg class="perf-chart" viewBox="0 0 ${w} ${h}" aria-labelledby="perfChartTitle perfChartDesc"><title id="perfChartTitle">Evolução da taxa de vitória por mês</title><desc id="perfChartDesc">Vitórias divididas pelas partidas disputadas de cada mês. Meses sem partidas interrompem a linha. Os números estão disponíveis na tabela abaixo.</desc>${grids}${paths}${points}${ticks}</svg><p class="muted" data-chart-readout aria-live="polite">Toque em um ponto, passe o cursor ou use Tab para consultar o mês. A linha não une meses sem partidas.</p><details class="perf-chart-data"><summary>Ver números por mês</summary><div class="perf-table-scroll" tabindex="0"><table><caption>Resultados mensais do período selecionado</caption><thead><tr><th>Mês</th><th>Torneios</th><th>Partidas</th><th>Vitórias</th><th>Taxa de vitória</th></tr></thead><tbody>${series.map((m) => `<tr><th scope="row">${esc(label(m.month))}</th><td>${m.events}</td><td>${m.played}</td><td>${m.wins}</td><td>${percent(m.rate)}</td></tr>`).join('')}</tbody></table></div></details>`;
}
