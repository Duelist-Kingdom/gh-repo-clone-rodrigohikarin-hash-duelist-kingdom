import { GAMES } from './swiss-core.mjs';
import { escapeOptionalHtml as esc } from './ui/dom.js';
import { eventImage, eventCheckin, bindCalendarCheckin } from './calendar-actions.js';
import { calendarEditor } from './calendar-editor.js';
const $ = (id) => document.getElementById(id),
  form = $('editor');
let current = null,
  version = 0;
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
}).formatToParts(new Date());
$('month').value =
  parts.find((p) => p.type === 'year').value +
  '-' +
  parts.find((p) => p.type === 'month').value;
const options =
  Object.entries(GAMES)
    .map(([id, g]) => `<option value="${id}">${esc(g.name)}</option>`)
    .join('') + '<option value="other">Outros / comunidade</option>';
$('game').insertAdjacentHTML('beforeend', options);
form.elements.game.innerHTML = options;
const names = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };
const gameStyle = (game) => (Object.hasOwn(GAMES, game) ? game : 'other');
const todayInBrasilia = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const card = (e) => {
  const date = new Date(e.date + 'T12:00:00');
  return `<article class="calendar-card ${e.status === 'cancelled' ? 'cancelled' : ''}" data-event-game="${gameStyle(e.game)}">${eventImage(e)}<div class="event-card-top"><time class="event-date" datetime="${esc(e.date)}"><b>${esc(e.date.slice(8))}</b><span>${esc(date.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))}</span></time><span class="event-game">${esc(GAMES[e.game]?.name || 'Comunidade')}</span></div><p class="event-kind">${e.type === 'tournament' ? 'Torneio' : 'Evento'} · ${esc(e.time)}</p><h3>${esc(e.title)}</h3><strong class="event-store">${esc(e.storeName)}</strong><p class="event-date-full">${esc(e.date.split('-').reverse().join('/'))} · Horário de Brasília</p><p class="event-location">${esc(e.location)}</p><p class="description">${esc(e.description)}</p><div class="event-footer"><span class="event-state">${names[e.status]}</span>${e.link && e.status !== 'cancelled' ? `<a href="${esc(e.link)}" target="_blank" rel="noopener noreferrer">Informações e inscrição</a>` : ''}</div>${eventCheckin(e, current?.authenticated)}</article>`;
};
async function load() {
  const n = ++version;
  $('status').textContent = 'Carregando a programação…';
  try {
    const query = new URLSearchParams({
      month: $('month').value,
      game: $('game').value,
      store: $('store').value,
      type: $('type').value,
    });
    const response = await fetch('/api/calendar?' + query, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
    });
    const data = await response.json();
    if (n !== version) return;
    if (!response.ok) throw Error(data.error);
    current = data;
    const selected = $('store').value;
    $('store').innerHTML =
      '<option value="">Todas as lojas</option>' +
      data.stores
        .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
        .join('');
    $('store').value = selected;
    const [year, month] = $('month').value.split('-').map(Number),
      first = new Date(year, month - 1, 1),
      days = new Date(year, month, 0).getDate();
    $('month-title').textContent = first.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });
    $('calendar').innerHTML =
      ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
        .map((d) => `<div class="weekday">${d}</div>`)
        .join('') +
      Array.from({ length: first.getDay() }, () => '<div class="blank"></div>').join('') +
      Array.from({ length: days }, (_, i) => {
        const date = $('month').value + '-' + String(i + 1).padStart(2, '0'),
          events = data.events.filter((e) => e.date === date);
        return `<div class="calendar-day ${events.length ? 'has-events' : ''} ${date === todayInBrasilia() ? 'is-today' : ''}"><b ${date === todayInBrasilia() ? 'aria-current="date"' : ''}>${i + 1}</b>${events.map((e) => `<a class="day-event ${e.status === 'cancelled' ? 'cancelled' : ''}" data-event-game="${gameStyle(e.game)}" href="#event-${encodeURIComponent(e.store + '-' + e.id)}"><time>${esc(e.time)}</time>${esc(e.title)}${e.status === 'cancelled' ? ' (cancelado)' : ''}</a>`).join('')}</div>`;
      }).join('');
    $('events').innerHTML = data.events.length
      ? data.events
          .map(
            (e) =>
              `<div id="event-${encodeURIComponent(e.store + '-' + e.id)}">${card(e)}</div>`,
          )
          .join('')
      : '<div class="calendar-empty"><h3>Sua próxima partida ainda está por vir.</h3><p>Nenhum evento publicado para estes filtros. Experimente outro mês, jogo ou loja.</p></div>';
    $('status').textContent = data.events.length + ' evento(s) encontrado(s).';
    form.hidden = !data.managedStores.length;
    $('manage-info').innerHTML = data.managedStores.length
      ? 'Escolha sua loja ou Organizador independente. Rascunhos ficam visíveis apenas à organização responsável.'
      : '<a href="/entrar?returnTo=%2Fcalendario%23manage">Entre na conta Avalon para publicar pela sua loja ou como organizador.</a>';
    const selectedStore = form.elements.store.value;
    form.elements.store.innerHTML = data.managedStores
      .map(
        (s) =>
          `<option value="${esc(s.id)}">${esc(s.name)}${s.published ? '' : ' (perfil não publicado)'}</option>`,
      )
      .join('');
    if (data.managedStores.some((s) => s.id === selectedStore))
      form.elements.store.value = selectedStore;
    syncPublisher();
    $('managed-events').innerHTML = data.managedEvents
      .map(
        (e, i) =>
          `<div class="managed-row"><span>${esc(e.date)} · ${esc(e.title)} · ${esc(e.storeName)} · ${names[e.status]}</span><button type="button" data-edit="${i}">Editar anúncio</button></div>`,
      )
      .join('');
    document.querySelectorAll('[data-edit]').forEach(
      (b) =>
        (b.onclick = () => {
          const event = data.managedEvents[Number(b.dataset.edit)];
          for (const key of [
            'id',
            'revision',
            'store',
            'title',
            'type',
            'game',
            'date',
            'time',
            'location',
            'description',
            'link',
            'status',
            'organizerName',
          ])
            form.elements[key].value = event[key] ?? '';
          form.elements.store.disabled = true;
          form.elements.checkinEnabled.checked = event.checkinEnabled !== false;
          syncPublisher();
          setImageEditor(event);
          form.scrollIntoView({ behavior: 'smooth' });
        }),
    );
  } catch (error) {
    if (n !== version) return;
    $('status').textContent =
      (error.message || 'Falha ao carregar a agenda.') + ' Tente consultar novamente.';
    $('events').innerHTML = '';
    $('calendar').innerHTML = '';
  }
}
$('filters').onsubmit = (e) => {
  e.preventDefault();
  load();
};
for (const id of ['game', 'store', 'type', 'month']) $(id).onchange = load;
for (const [id, step] of [
  ['prev', -1],
  ['next', 1],
])
  $(id).onclick = () => {
    const [y, m] = $('month').value.split('-').map(Number),
      d = new Date(y, m - 1 + step, 1);
    $('month').value = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    load();
  };
$('new-event').onclick = () => {
  const store = form.elements.store.value;
  form.reset();
  form.elements.revision.value = '0';
  form.elements.id.value = '';
  form.elements.store.disabled = false;
  form.elements.store.value = store;
  syncPublisher();
  setImageEditor(null);
  $('save-status').textContent = 'Novo anúncio.';
};
form.onsubmit = async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  values.store = form.elements.store.value;
  values.revision = Number(values.revision);
  values.checkinEnabled = form.elements.checkinEnabled.checked;
  $('save').disabled = true;
  $('save-status').textContent = 'Salvando…';
  try {
    const response = await fetch('/api/calendar', {
      method: 'POST',
      credentials: 'same-origin',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    form.elements.id.value = data.id;
    form.elements.revision.value = data.revision;
    form.elements.store.disabled = true;
    setImageEditor({
      ...data,
      imageUrl: data.imageKey
        ? '/api/calendar/media?' +
          new URLSearchParams({ store: data.store, event: data.id })
        : null,
    });
    $('month').value = data.date.slice(0, 7);
    $('save-status').textContent = 'Evento salvo: ' + names[data.status] + '.';
    await load();
  } catch (error) {
    $('save-status').textContent = error.message || 'Não foi possível salvar.';
  } finally {
    $('save').disabled = false;
  }
};
const { syncPublisher, setImageEditor } = calendarEditor(form, load);
bindCalendarCheckin($('events'), load);
load();

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    form.hidden = true;
    setImageEditor(null);
    document.getElementById('managed-events').innerHTML = '';
    load();
  }
});
