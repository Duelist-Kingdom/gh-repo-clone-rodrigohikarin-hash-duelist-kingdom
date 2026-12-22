import { escapeOptionalHtml as esc } from './ui/dom.js';
// The calendar page supplies its current form and reload callback.
export function calendarEditor(form, reload) {
  const $ = (id) => document.getElementById(id);
  let editing = null,
    previewUrl = null;
  let tournamentVersion = 0,
    desiredTournament = '';
  const tournaments = async () => {
    const n = ++tournamentVersion,
      store = form.elements.store.value,
      picker = form.elements.tournamentId;
    if (!picker) return;
    const preferred = picker.value || desiredTournament;
    picker.disabled = true;
    if (!store || !form.elements.date.value || !form.elements.game.value) {
      picker.innerHTML = '<option value="">Selecione o jogo e a data primeiro</option>';
      return;
    }
    try {
      const endpoint =
        store === '@organizer'
          ? '/api/organizer/events'
          : '/api/events?' + new URLSearchParams({ store });
      const r = await fetch(endpoint, {
          credentials: 'same-origin',
          cache: 'no-store',
          redirect: 'error',
        }),
        data = await r.json();
      if (n !== tournamentVersion) return;
      if (!r.ok) throw Error(data.error || 'Não foi possível consultar os torneios.');
      const options = data.events
        .map((x) => x.event)
        .filter(
          (e) =>
            (e.game || 'yugioh') === form.elements.game.value &&
            e.date === form.elements.date.value,
        );
      picker.innerHTML =
        '<option value="">Sem torneio ligado</option>' +
        options
          .map((e) => `<option value="${esc(e.id)}">${esc(e.name)}</option>`)
          .join('');
      if (options.some((e) => e.id === preferred)) picker.value = preferred;
      picker.disabled = false;
    } catch (error) {
      if (n === tournamentVersion)
        picker.innerHTML = `<option value="">${esc(error.message)}</option>`;
    }
  };
  const syncPublisher = () => {
    const independent = form.elements.store.value === '@organizer';
    $('organizer-name-label').hidden = !independent;
    form.elements.organizerName.required = independent;
    tournaments();
  };
  form.elements.store.addEventListener('change', () => {
    desiredTournament = '';
    if (form.elements.tournamentId) form.elements.tournamentId.value = '';
    syncPublisher();
  });
  for (const key of ['game', 'date'])
    form.elements[key].addEventListener('change', () => {
      desiredTournament = '';
      tournaments();
    });
  form.elements.tournamentId?.addEventListener('change', () => {
    desiredTournament = form.elements.tournamentId.value;
  });
  const setImageEditor = (event) => {
    desiredTournament = event?.tournamentId || '';
    if (form.elements.tournamentId) form.elements.tournamentId.value = '';
    tournaments();
    editing = event ? { id: event.id, store: event.store } : null;
    $('event-image-editor').hidden = !editing;
    $('image-status').textContent = '';
    $('checkin-list').innerHTML = '';
    $('event-image-file').value = '';
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }
    const image = $('event-image-preview');
    image.hidden = !event?.imageUrl;
    if (event?.imageUrl) image.src = event.imageUrl;
    $('remove-event-image').disabled = !event?.imageUrl;
  };
  $('event-image-file').onchange = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const file = $('event-image-file').files[0];
    if (file) {
      previewUrl = URL.createObjectURL(file);
      $('event-image-preview').src = previewUrl;
      $('event-image-preview').hidden = false;
    }
  };
  const upload = async (remove = false) => {
    if (!editing) return;
    const file = $('event-image-file').files[0];
    if (
      !remove &&
      (!file ||
        !['image/jpeg', 'image/png'].includes(file.type) ||
        file.size > 4 * 1024 * 1024)
    ) {
      $('image-status').textContent = 'Escolha JPEG ou PNG de até 4 MB.';
      return;
    }
    const target = { ...editing },
      buttons = ['upload-event-image', 'remove-event-image'];
    buttons.forEach((id) => ($(id).disabled = true));
    $('image-status').textContent = 'Salvando imagem…';
    try {
      const response = await fetch(
        '/api/calendar/media?' +
          new URLSearchParams({
            store: target.store,
            event: target.id,
            revision: form.elements.revision.value,
          }),
        {
          method: remove ? 'DELETE' : 'PUT',
          credentials: 'same-origin',
          redirect: 'error',
          headers: remove ? {} : { 'Content-Type': file.type },
          ...(!remove ? { body: file } : {}),
        },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Falha ao salvar a imagem.');
      if (editing?.id === target.id && editing?.store === target.store) {
        form.elements.revision.value = data.revision;
        setImageEditor({ ...target, imageUrl: data.imageUrl });
        $('image-status').textContent = remove ? 'Imagem removida.' : 'Imagem salva.';
      }
      await reload();
    } catch (error) {
      $('image-status').textContent = error.message;
    } finally {
      buttons.forEach((id) => ($(id).disabled = false));
    }
  };
  $('upload-event-image').onclick = () => upload(false);
  $('remove-event-image').onclick = () => upload(true);
  $('show-event-checkins').onclick = async () => {
    if (!editing) return;
    const target = { ...editing };
    $('checkin-list').textContent = 'Carregando pré-check-ins…';
    try {
      const response = await fetch(
        '/api/calendar/checkins?' +
          new URLSearchParams({ store: target.store, event: target.id }),
        { credentials: 'same-origin', cache: 'no-store', redirect: 'error' },
      );
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (editing?.id !== target.id || editing?.store !== target.store) return;
      const box = $('checkin-list');
      box.replaceChildren();
      const title = document.createElement('h3');
      title.textContent = data.total + ' pré-check-in(s)';
      box.append(title);
      const list = document.createElement('ul');
      for (const item of data.checkins) {
        const li = document.createElement('li');
        li.textContent =
          item.name +
          ' · ' +
          new Date(item.createdAt).toLocaleString('pt-BR', {
            timeZone: 'America/Sao_Paulo',
          });
        li.textContent += item.confirmedAt
          ? ' · Presença confirmada'
          : ' · Presença a confirmar';
        list.append(li);
      }
      box.append(list);
    } catch (error) {
      $('checkin-list').textContent = error.message;
    }
  };
  return { syncPublisher, setImageEditor };
}
