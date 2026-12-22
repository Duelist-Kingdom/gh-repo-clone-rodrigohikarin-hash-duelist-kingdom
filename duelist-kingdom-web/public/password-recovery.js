const $ = (id) => document.getElementById(id);
let token = new URLSearchParams(location.hash.slice(1)).get('token') || '';
const resetting = location.pathname === '/redefinir-senha';
// O segredo fica apenas na memória desta página; não permanece na barra de endereço.
if (location.hash || location.search) history.replaceState(null, '', location.pathname);
let enabled = false,
  busy = false,
  timer = null;
const status = (text, error = false) => {
  $('recoveryStatus').textContent = text;
  $('recoveryStatus').classList.toggle('error', error);
};
async function post(path, body) {
  const r = await fetch('/api/avalon-auth/' + path, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const d = await r.json();
  if (!r.ok)
    throw Object.assign(
      Error(
        r.status === 429
          ? 'Muitas tentativas. Aguarde um minuto antes de tentar novamente.'
          : r.status === 503
            ? 'A recuperação por e-mail aguarda ativação pela administração.'
            : path === 'reset-password'
              ? 'O link é inválido, expirou ou já foi usado. Solicite um novo link.'
              : d.error || 'Não foi possível solicitar o link. Tente novamente.',
      ),
      { status: r.status },
    );
  return d;
}
function controls(form, disabled) {
  form.querySelectorAll('input,button').forEach((el) => (el.disabled = disabled));
}
function cooldown() {
  let seconds = 60;
  const button = $('recoveryForm').querySelector('button');
  button.disabled = true;
  button.textContent = `Reenviar link em ${seconds}s`;
  timer = setInterval(() => {
    seconds--;
    button.textContent = seconds
      ? `Reenviar link em ${seconds}s`
      : 'Reenviar link de recuperação';
    if (!seconds) {
      clearInterval(timer);
      timer = null;
      button.disabled = !enabled;
    }
  }, 1000);
}
$('requestArea').hidden = resetting;
$('resetArea').hidden = !resetting;
if (resetting && !/^[A-Za-z0-9_-]{20,256}$/.test(token)) {
  $('resetForm').hidden = true;
  $('newRecovery').hidden = false;
  status('Abra o link recebido no e-mail. Se ele expirou, solicite outro.', true);
}
async function initialize() {
  try {
    const r = await fetch('/api/avalon-auth/recovery-config', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (!r.ok) throw Error();
    enabled = (await r.json()).enabled === true;
    $('recoveryUnavailable').hidden = enabled;
    if (!enabled) {
      status('Recuperação por e-mail ainda não ativada.');
      return;
    }
    if (!resetting || !$('resetForm').hidden) {
      status(resetting ? 'Escolha sua nova senha.' : 'Pronto para solicitar seu link.');
      document
        .querySelectorAll('.recovery-layout button')
        .forEach((b) => (b.disabled = false));
    }
  } catch {
    status(
      'Não foi possível conferir a recuperação. Atualize a página para tentar novamente.',
      true,
    );
  }
}
$('recoveryForm').onsubmit = async (e) => {
  e.preventDefault();
  if (busy || !enabled || timer) return;
  busy = true;
  const form = e.currentTarget;
  const email = new FormData(form).get('email').trim();
  controls(form, true);
  status('Solicitando seu link…');
  try {
    await post('request-password-reset', { email });
    status(
      'Se houver uma conta com esse e-mail, enviaremos um link de recuperação. Confira sua caixa de entrada e o spam.',
    );
    controls(form, false);
    cooldown();
  } catch (e) {
    status(e.message, true);
    controls(form, false);
    if (e.status === 429) cooldown();
  } finally {
    busy = false;
  }
};
$('resetForm').onsubmit = async (e) => {
  e.preventDefault();
  if (busy || !enabled || !token) return;
  const form = e.currentTarget,
    d = new FormData(form),
    password = d.get('newPassword');
  if (password !== d.get('confirmation')) {
    status('As duas senhas precisam ser iguais.', true);
    return;
  }
  busy = true;
  controls(form, true);
  status('Atualizando sua senha…');
  try {
    await post('reset-password', { token, newPassword: password });
    token = '';
    form.reset();
    form.hidden = true;
    status(
      'Senha atualizada. Entre no Avalon com sua nova senha. As sessões anteriores foram encerradas.',
    );
    if ('BroadcastChannel' in window) {
      const c = new BroadcastChannel('avalon-auth');
      c.postMessage('changed');
      c.close();
    }
  } catch (e) {
    status(e.message, true);
    if (e.status !== 429 && e.status !== 503) $('newRecovery').hidden = false;
    controls(form, false);
  } finally {
    busy = false;
  }
};
window.addEventListener('pagehide', () => {
  token = '';
  if (timer) clearInterval(timer);
  document.querySelectorAll('input[type=password]').forEach((i) => (i.value = ''));
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
initialize();
