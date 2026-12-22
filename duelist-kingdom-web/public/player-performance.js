import { GAMES } from './swiss-core.mjs';
import { escapeOptionalHtml as esc } from './ui/dom.js';
import { monthSeries, goalProgress, trendMarkup } from './performance-visuals.mjs';
const $ = (id) => document.getElementById(id);
const dateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
}).formatToParts(new Date());
const month =
  dateParts.find((p) => p.type === 'year').value +
  '-' +
  dateParts.find((p) => p.type === 'month').value;
$('perfFrom').value = month.slice(0, 4) + '-01';
$('perfTo').value = month;
$('perfGame').innerHTML = Object.entries(GAMES)
  .map(([id, g]) => `<option value="${id}">${esc(g.name)}</option>`)
  .join('');
let data = null,
  version = 0,
  page = 1,
  saving = false,
  savingGoals = false,
  goalsDirty = false,
  goals = null,
  dirty = new Set();
const rate = (v) =>
  v === null
    ? 'Sem partidas'
    : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v) + '%';
const outcome = {
  wins: 'Vitória',
  losses: 'Derrota',
  draws: 'Empate',
  doubleLosses: 'Derrota dupla',
};
const placementLabel = (p) =>
  !p || !Number.isInteger(p.from)
    ? 'Colocação não confirmada'
    : p.from === p.to
      ? `${p.from}º lugar`
      : `${p.from}º–${p.to}º lugar`;
const selected = () =>
  data?.events.filter(
    (e) => !$('perfSource').value || e.scope === $('perfSource').value,
  ) || [];
async function request(url, options = {}) {
  const r = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    ...options,
  });
  const d = await r.json();
  if (!r.ok)
    throw Object.assign(Error(d.error || 'Falha na consulta.'), { status: r.status });
  return d;
}
function totals(events) {
  const t = {
    events: events.length,
    played: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    doubleLosses: 0,
    byes: 0,
    pending: 0,
  };
  for (const e of events)
    for (const k of [
      'played',
      'wins',
      'losses',
      'draws',
      'doubleLosses',
      'byes',
      'pending',
    ])
      t[k] += e.stats[k];
  t.winRate = t.played ? Math.round((t.wins / t.played) * 1000) / 10 : null;
  const confirmed = events.filter((e) => Number.isInteger(e.placement?.from));
  t.top4 = confirmed.filter((e) => e.placement.top4).length;
  t.bestPlacement =
    confirmed.map((e) => e.placement).sort((a, b) => a.from - b.from || a.to - b.to)[0] ||
    null;
  t.placementUnknown = events.length - confirmed.length;
  return t;
}
function summarize() {
  const events = selected(),
    t = totals(events);
  $('perfMetrics').innerHTML = [
    ['Torneios', t.events],
    ['Partidas', t.played],
    ['Vitórias', t.wins],
    ['Derrotas', t.losses + t.doubleLosses],
    ['Empates', t.draws],
    ['Taxa de vitória', rate(t.winRate)],
    ['Vezes no Top 4', t.top4],
    [
      'Melhor colocação',
      t.bestPlacement ? placementLabel(t.bestPlacement) : 'Sem colocação confirmada',
    ],
  ]
    .map(([label, value]) => `<div><span>${label}</span><strong>${value}</strong></div>`)
    .join('');
  const decks = new Map();
  for (const e of events) {
    if (e.note.deck) {
      const key = e.note.deck
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim()
        .toLocaleLowerCase('pt-BR');
      if (!decks.has(key)) decks.set(key, []);
      decks.get(key).push(e);
    }
  }
  renderTrend();
  renderGoals();
  $('perfDecks').innerHTML = decks.size
    ? `<div class="perf-table-scroll" tabindex="0" aria-label="Desempenho por deck"><table><thead><tr><th>Deck</th><th>Torneios</th><th>Partidas</th><th>Vitórias</th></tr></thead><tbody>${[
        ...decks.values(),
      ]
        .sort((a, b) => b.length - a.length)
        .map((items) => {
          const s = totals(items);
          return `<tr><th scope="row">${esc(items[0].note.deck)}</th><td>${s.events}</td><td>${s.played}</td><td>${rate(s.winRate)}</td></tr>`;
        })
        .join('')}</tbody></table></div>`
    : '<p>Informe o deck usado no diário para comparar suas participações.</p>';
  $('perfQuality').textContent =
    `${events.filter((e) => e.note.deck).length} de ${events.length} torneios com deck informado · ${events.filter((e) => e.note.learning).length} com aprendizado. ${t.byes} bye(s) separados · ${t.doubleLosses} derrota(s) dupla(s) · ${t.pending} mesa(s) pendente(s), excluídas da taxa. ${t.placementUnknown} torneio(s) sem colocação confirmada. ${events.filter((e) => e.note.resultsChanged).length} anotação(ões) com resultados atualizados pela organização.`;
}
function renderEvents() {
  const events = selected(),
    pages = Math.max(1, Math.ceil(events.length / 8));
  page = Math.min(page, pages);
  $('perfCount').textContent = `${events.length} torneio(s)`;
  $('perfEvents').innerHTML = events.length
    ? events
        .slice((page - 1) * 8, page * 8)
        .map((e) => {
          const index = data.events.indexOf(e),
            s = e.stats,
            n = e.note;
          return `<article class="perf-event"><div class="perf-event-head"><div><p>${esc(e.date.split('-').reverse().join('/'))} · ${esc(e.sourceName)}</p><h3>${esc(e.name)}</h3><p>${esc(GAMES[e.game]?.name)} · ${esc(e.format)}</p><p class="perf-placement"><strong>${placementLabel(e.placement)}</strong></p></div><div class="perf-record"><strong>${s.wins} V · ${s.losses + s.doubleLosses} D · ${s.draws} E</strong><span>${s.swissPoints} pontos no suíço · ${s.byes} bye(s)</span></div></div>
    <details><summary>Ver minhas partidas (${s.played})</summary>${e.matches.length ? `<div class="perf-table-scroll" tabindex="0"><table><thead><tr><th>Fase / rodada</th><th>Adversário</th><th>Resultado</th></tr></thead><tbody>${e.matches.map((m) => `<tr><td>${m.phase === 'cut' ? 'Top Cut' : 'Suíço'} · ${m.round}</td><td>${esc(m.opponent)}</td><td>${outcome[m.outcome]}</td></tr>`).join('')}</tbody></table></div>` : '<p>Sem partidas disputadas com resultado registrado.</p>'}</details>
    <details class="perf-journal"><summary>Meu diário ${n.revision ? '· salvo' : '· adicionar informações'}</summary><form data-perf-note="${index}">
    ${n.resultsChanged ? '<p class="perf-notice">A organização atualizou este torneio depois da sua anotação. Confira os resultados e salve novamente após revisar seu diário.</p>' : ''}
    ${e.deckSource === 'checkin' ? '<p class="muted">Deck informado no pré-check-in. Ao salvar este diário, o deck daqui passa a ser usado nas estatísticas.</p>' : ''}
    ${e.deckAmbiguous ? '<p class="perf-notice">Há mais de um pré-check-in associado a este torneio. Informe o deck neste diário para confirmar qual foi usado.</p>' : ''}
    <label>Deck / arquétipo usado <input name="deck" value="${esc(n.deck)}" maxlength="100" placeholder="Ex.: nome do deck ou líder" /></label>
    <label>Meu objetivo neste torneio <input name="goal" value="${esc(n.goal)}" maxlength="300" placeholder="Ex.: melhorar decisões nas primeiras rodadas" /></label>
    <label>Aprendizados e ajustes para o próximo evento <textarea name="learning" rows="4" maxlength="1500" placeholder="O que funcionou? O que você pretende ajustar?">${esc(n.learning)}</textarea></label>
    <p class="muted">Até 100 caracteres para deck, 300 para objetivo e 1.500 para aprendizados. Evite dados pessoais de outras pessoas. Deixe os campos vazios e salve para limpar sua anotação.</p>
    <button type="submit">Salvar meu diário</button><p data-note-status role="status" aria-live="polite">${n.updatedAt ? 'Última atualização: ' + esc(new Date(n.updatedAt).toLocaleString('pt-BR')) : 'Ainda não salvo.'}</p></form></details></article>`;
        })
        .join('')
    : '<div class="perf-empty"><h3>Sua próxima participação começa esta história</h3><p>Não há resultados vinculados neste jogo e período. Você pode ampliar a consulta para até 12 meses ou conferir seu vínculo com a loja.</p><a href="/calendario">Encontrar um torneio</a></div>';
  $('perfPrev').disabled = page <= 1;
  $('perfNext').disabled = page >= pages;
  $('perfPage').textContent = `Página ${page} de ${pages}`;
}
let trendWidth = 0;
function renderTrend() {
  if (!data) return;
  trendWidth = $('perfTrend').clientWidth;
  $('perfTrend').innerHTML = trendMarkup(
    monthSeries(selected(), data.from, data.to),
    trendWidth,
  );
}
function renderGoals() {
  if (!goals) {
    $('perfGoalsProgress').innerHTML = '';
    return;
  }
  const p = goalProgress(selected(), goals);
  const card = (title, value, target, unit, progress, done) =>
    `<div class="perf-goal-card ${done ? 'is-complete' : ''}"><div><h4>${title}</h4><span>${done ? 'Meta atingida' : 'Em progresso'}</span></div><p><strong>${value}</strong> de ${target}${unit}</p><progress max="100" value="${progress}" aria-label="Progresso: ${esc(title)}">${Math.round(progress)}%</progress></div>`;
  const rateLabel =
    p.rate === null
      ? 'Sem partidas'
      : !p.rateDone && p.rate >= goals.winRateTarget
        ? 'Quase ' + rate(p.rate)
        : rate(p.rate);
  $('perfGoalsProgress').innerHTML =
    card(
      `Top 4 em ${goals.top4Target} torneios`,
      p.top4,
      goals.top4Target,
      ' torneios',
      p.top4Percent,
      p.top4Done,
    ) +
    card(
      `Chegar a ${goals.winRateTarget}% de vitórias`,
      rateLabel,
      goals.winRateTarget,
      '%',
      p.ratePercent,
      p.rateDone,
    );
}
function navigate(action) {
  if (saving || savingGoals) return false;
  if (
    (dirty.size || goalsDirty) &&
    !window.confirm(
      'Há alterações não salvas no diário ou nas metas. Deseja sair e descartar essas edições?',
    )
  )
    return false;
  dirty.clear();
  goalsDirty = false;
  action();
  return true;
}
async function load() {
  const n = ++version;
  $('perfContent').hidden = true;
  $('perfStatus').classList.remove('hub-error');
  $('perfStatus').textContent = 'Consultando sua trajetória nos torneios…';
  data = null;
  try {
    const [d, g] = await Promise.all([
      request(
        '/api/player-performance?' +
          new URLSearchParams({
            from: $('perfFrom').value,
            to: $('perfTo').value,
            game: $('perfGame').value,
          }),
      ),
      request(
        '/api/player-goals?' + new URLSearchParams({ game: $('perfGame').value }),
      ).catch((e) => ({ error: e.message })),
    ]);
    if (n !== version) return;
    if (!g.error && g.accountId !== d.accountId)
      throw Error('A conta mudou durante a consulta. Consulte novamente.');
    data = d;
    goals = g.error ? null : g;
    $('perfGoalsStatus').textContent = g.error
      ? 'Não foi possível carregar suas metas. Consulte novamente.'
      : '';
    $('perfSaveGoals').disabled = !goals;
    for (const id of ['perfTop4Target', 'perfRateTarget']) $(id).disabled = !goals;
    $('perfTop4Target').value = goals?.top4Target || '';
    $('perfRateTarget').value = goals?.winRateTarget || '';
    page = 1;
    source = '';
    const sources = new Map(d.events.map((e) => [e.scope, e.sourceName]));
    $('perfSource').innerHTML =
      '<option value="">Todas as minhas participações</option>' +
      [...sources]
        .map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`)
        .join('');
    $('perfContent').hidden = false;
    summarize();
    renderEvents();
    $('perfStatus').textContent =
      `Resultados oficiais atualizados. ${d.ambiguous ? `${d.ambiguous} evento(s) com vínculo ambíguo foram separados; peça à organização para conferir os cadastros.` : 'Anotações vinculadas somente à sua conta.'}`;
  } catch (e) {
    if (n !== version) return;
    $('perfStatus').textContent = e.message;
    $('perfStatus').classList.add('hub-error');
  }
}
$('perfFilters').onsubmit = (e) => {
  e.preventDefault();
  navigate(load);
};
let source = '';
$('perfSource').onchange = () => {
  const next = $('perfSource').value;
  if (
    navigate(() => {
      source = next;
      page = 1;
      summarize();
      renderEvents();
    })
  )
    return;
  $('perfSource').value = source;
};
$('perfPrev').onclick = () =>
  navigate(() => {
    page--;
    renderEvents();
  });
$('perfNext').onclick = () =>
  navigate(() => {
    page++;
    renderEvents();
  });
$('perfEvents').addEventListener('input', (e) => {
  const form = e.target.closest('[data-perf-note]');
  if (form) dirty.add(form.dataset.perfNote);
});
$('perfEvents').addEventListener('submit', async (ev) => {
  const form = ev.target.closest('[data-perf-note]');
  if (!form) return;
  ev.preventDefault();
  if (saving) return;
  const event = data.events[Number(form.dataset.perfNote)],
    input = new FormData(form),
    status = form.querySelector('[data-note-status]');
  saving = true;
  const controls = [...form.querySelectorAll('input,textarea,button')];
  controls.forEach((el) => (el.disabled = true));
  status.textContent = 'Salvando seu diário…';
  try {
    const result = await request('/api/player-performance', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-avalon-account': data.accountId },
      body: JSON.stringify({
        scope: event.scope,
        event: event.id,
        revision: event.note.revision,
        eventRevision: event.eventRevision,
        deck: input.get('deck'),
        goal: input.get('goal'),
        learning: input.get('learning'),
      }),
    });
    event.note = result.note;
    dirty.delete(form.dataset.perfNote);
    summarize();
    status.textContent = 'Diário salvo na sua conta. Resultados oficiais preservados.';
    form.closest('details').querySelector('summary').textContent = 'Meu diário · salvo';
  } catch (e) {
    status.textContent =
      e.message +
      (e.status === 409 ? ' Copie suas anotações antes de consultar novamente.' : '');
  } finally {
    saving = false;
    controls.forEach((el) => (el.disabled = false));
  }
});
$('perfGoalsForm').addEventListener('input', () => {
  goalsDirty = true;
});
$('perfGoalsForm').onsubmit = async (e) => {
  e.preventDefault();
  if (!goals || !data || saving || savingGoals) return;
  savingGoals = true;
  $('perfSaveGoals').disabled = true;
  $('perfGoalsStatus').textContent = 'Salvando suas metas…';
  try {
    goals = await request('/api/player-goals', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-avalon-account': data.accountId },
      body: JSON.stringify({
        game: data.game,
        top4Target: Number($('perfTop4Target').value),
        winRateTarget: Number($('perfRateTarget').value),
        revision: goals.revision,
      }),
    });
    goalsDirty = false;
    renderGoals();
    $('perfGoalsStatus').textContent = 'Metas salvas na sua conta para este jogo.';
  } catch (error) {
    $('perfGoalsStatus').textContent = error.message;
  } finally {
    savingGoals = false;
    $('perfSaveGoals').disabled = false;
  }
};
let resizeFrame;
if (typeof ResizeObserver !== 'undefined')
  new ResizeObserver(() => {
    if (Math.abs($('perfTrend').clientWidth - trendWidth) < 1) return;
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(renderTrend);
  }).observe($('perfTrend'));
for (const event of ['focusin', 'pointerover', 'click'])
  $('perfTrend').addEventListener(event, (e) => {
    const point = e.target.closest('.perf-chart-point'),
      readout = $('perfTrend').querySelector('[data-chart-readout]');
    if (point && readout) readout.textContent = point.getAttribute('aria-label');
  });
window.addEventListener('beforeunload', (e) => {
  if (dirty.size || saving || savingGoals || goalsDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted && !dirty.size && !saving && !savingGoals && !goalsDirty) load();
});
load();
