import { escapeOptionalHtml as esc } from './ui/dom.js';
export function eventImage(e) {
  return typeof e.imageUrl === 'string' && e.imageUrl.startsWith('/api/calendar/media?')
    ? `<a class="calendar-event-image" href="${esc(e.imageUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Ampliar imagem de ${esc(e.title)}"><img src="${esc(e.imageUrl)}" alt="Imagem de chamada: ${esc(e.title)}" loading="lazy" decoding="async" width="800" height="450" /></a>`
    : '';
}
export function eventCheckin(e, authenticated) {
  const open =
    e.status === 'published' &&
    e.checkinEnabled !== false &&
    Date.now() < Date.parse(e.date + 'T' + e.time + ':00-03:00');
  if (!e.myCheckin && !open)
    return e.checkinEnabled !== false && e.status === 'published'
      ? '<p class="calendar-checkin-closed">Pré-check-in encerrado</p>'
      : '';
  const deckField =
    authenticated && e.type === 'tournament' && open
      ? `<label>Deck / arquétipo usado (opcional)<input data-checkin-deck maxlength="100" value="${esc(e.myDeck || '')}" data-deck-revision="${e.myDeckRevision || 0}" placeholder="Ex.: nome do deck ou líder" /><small>Até 100 caracteres. Privado: usado na sua comparação de desempenho por deck.</small></label>`
      : authenticated && e.myDeck
        ? `<p>Seu deck: ${esc(e.myDeck)}</p>`
        : '';
  const button = (action, label) =>
    `<button type="button" data-calendar-checkin="${action}" data-store="${esc(e.store)}" data-event="${esc(e.id)}">${label}</button>`;
  return `<div class="calendar-checkin-box" data-checkin-account="${esc(e.myAccountId || '')}">${e.myCheckin ? '<strong>Pré-check-in realizado</strong>' : ''}${!authenticated ? '<a href="/entrar?returnTo=%2Fcalendario">Entre para fazer pré-check-in</a>' : `${deckField}${e.myCheckin ? (open && e.type === 'tournament' ? button('checkin', 'Salvar deck') : '') + button('cancel', 'Cancelar pré-check-in') : button('checkin', 'Fazer pré-check-in')}`}<p>Registra sua intenção de participar. Vaga e presença são confirmadas pela organização.</p><span role="status" aria-live="polite"></span></div>`;
}
export function bindCalendarCheckin(root, reload) {
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-calendar-checkin]');
    if (!button || !root.contains(button)) return;
    const box = button.closest('.calendar-checkin-box');
    const feedback = box.querySelector('[role="status"]');
    const input = box.querySelector('[data-checkin-deck]');
    if (input && input.value.length > 100) {
      feedback.textContent = 'Use até 100 caracteres para o deck.';
      return;
    }
    const controls = [...box.querySelectorAll('button,input')];
    controls.forEach((c) => (c.disabled = true));
    feedback.textContent = 'Salvando…';
    try {
      const response = await fetch('/api/calendar/checkin', {
        method: 'POST',
        credentials: 'same-origin',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          ...(box.dataset.checkinAccount
            ? { 'x-avalon-account': box.dataset.checkinAccount }
            : {}),
        },
        body: JSON.stringify({
          store: button.dataset.store,
          event: button.dataset.event,
          action: button.dataset.calendarCheckin,
          ...(input && button.dataset.calendarCheckin === 'checkin'
            ? { deck: input.value, deckRevision: Number(input.dataset.deckRevision) }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Não foi possível salvar.');
      feedback.textContent = data.checkedIn
        ? 'Pré-check-in realizado.'
        : 'Pré-check-in cancelado.';
      await reload();
    } catch (error) {
      feedback.textContent = error.message;
      controls.forEach((c) => (c.disabled = false));
    }
  });
}
