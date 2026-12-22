const $ = (id) => document.getElementById(id),
  id = new URLSearchParams(location.search).get('id');
async function request(body) {
  const r = await fetch(
    '/api/desktop/connections' + (!body && id ? '?id=' + encodeURIComponent(id) : ''),
    {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    },
  );
  const d = await r.json();
  if (!r.ok) throw Error(d.error || 'Falha ao consultar a conexão.');
  return d;
}
async function load() {
  try {
    const d = await request();
    $('pair-form').hidden = !d.pending || !d.stores.length;
    $('pair-status').textContent = d.pending
      ? d.stores.length
        ? 'Confira o nome do computador e escolha a loja.'
        : 'Sua conta precisa ser proprietária ou da equipe de gestão de uma loja.'
      : id
        ? 'A solicitação expirou ou já foi autorizada. No Windows, clique em Verificar autorização.'
        : 'Abra o Avalon Windows e escolha Conectar ao site para iniciar.';
    if (d.pending) {
      $('pair-device').value = d.pending.deviceName;
      $('pair-store').replaceChildren(
        ...d.stores.map((s) => {
          const o = document.createElement('option');
          o.value = s.id;
          o.textContent = s.name;
          return o;
        }),
      );
    }
    $('pair-connections').replaceChildren();
    for (const c of d.connections) {
      const row = document.createElement('div');
      row.className = 'managed-row';
      const label = document.createElement('span');
      label.textContent =
        c.deviceName +
        ' · ' +
        (d.stores.find((s) => s.id === c.storeId)?.name || 'Loja sem acesso') +
        ' · expira em ' +
        new Date(c.expiresAt).toLocaleDateString('pt-BR');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Revogar conexão';
      b.onclick = async () => {
        b.disabled = true;
        try {
          await request({ action: 'revoke', id: c.id });
          await load();
        } catch (e) {
          $('pair-status').textContent = e.message;
          b.disabled = false;
        }
      };
      row.append(label, b);
      $('pair-connections').append(row);
    }
  } catch (e) {
    $('pair-status').textContent = e.message;
  }
}
$('pair-form').onsubmit = async (event) => {
  event.preventDefault();
  $('save').disabled = true;
  try {
    await request({ action: 'approve', id, store: $('pair-store').value });
    await load();
    $('pair-status').textContent =
      'Computador autorizado. Volte ao Avalon Windows e clique em Verificar autorização.';
  } catch (e) {
    $('pair-status').textContent = e.message;
  } finally {
    $('save').disabled = false;
  }
};
load();
