// Envio transacional no servidor. Chave e links nunca são devolvidos pela API pública.
export function recoveryConfigured(env) {
  return (
    typeof env.AVALON_BREVO_API_KEY === 'string' &&
    env.AVALON_BREVO_API_KEY.length >= 20 &&
    typeof env.AVALON_MAIL_FROM === 'string' &&
    /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(env.AVALON_MAIL_FROM)
  );
}
export function recoveryMailer(env, { fetcher } = {}) {
  if (!recoveryConfigured(env)) return undefined;
  const origin = new URL(
    env.AVALON_AUTH_URL || 'https://duel-arena-tcg-hikari.rodrigohikarin.chatgpt.site',
  ).origin;
  return async ({ user, token }) => {
    const link = new URL('/redefinir-senha', origin);
    // Fragmentos não são enviados ao servidor ao abrir o link.
    link.hash = new URLSearchParams({ token }).toString();
    const text = `Você solicitou uma nova senha para sua conta Avalon.\n\nAbra este link para escolher uma nova senha:\n${link.href}\n\nO link pode ser usado uma vez e expira em 15 minutos. Se não foi você, ignore este e-mail. Sua senha atual continua válida até a redefinição.\n\nAvalon Tournament Store Manager`;
    let providerStatus = null,
      providerCode = null;
    try {
      // O runtime pode associar fetch ao contexto de cada requisição. Não capture
      // essa função no cache de autenticação; resolva e vincule no momento do envio.
      const send = fetcher || globalThis.fetch.bind(globalThis);
      const response = await send('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        // Nesta data de compatibilidade Workers não aceita redirect:error.
        // Manual não segue redirecionamentos; os 3xx são recusados abaixo por !ok.
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
        headers: {
          'api-key': env.AVALON_BREVO_API_KEY,
          'Content-Type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: 'Avalon', email: env.AVALON_MAIL_FROM },
          to: [{ email: user.email }],
          subject: 'Redefinir sua senha do Avalon',
          textContent: text,
          headers: { 'X-Mailin-custom': 'purpose:password-reset' },
          tags: ['avalon-password-reset'],
        }),
      });
      providerStatus = response.status;
      if (!response.ok) {
        // Somente o código técnico é registrado; mensagens podem conter dados pessoais.
        try {
          const result = await response.json();
          if (
            typeof result.code === 'string' &&
            /^[a-zA-Z0-9_-]{1,80}$/.test(result.code)
          )
            providerCode = result.code;
        } catch {}
        throw Error('delivery-failed');
      }
      console.info('avalon-recovery-email: accepted', { status: providerStatus });
      // Uma falha ao liberar o corpo não invalida um envio já aceito pelo provedor.
      try {
        await response.body?.cancel();
      } catch {}
    } catch (error) {
      // Não registrar endereço do destinatário, conteúdo, token ou resposta do provedor.
      console.error('avalon-recovery-email: delivery-failed', {
        status: providerStatus,
        code: providerCode,
        errorName: error?.name || 'Error',
        reason: /illegal invocation|incorrect this/i.test(error?.message || '')
          ? 'fetch-binding'
          : /different request/i.test(error?.message || '')
            ? 'request-context'
            : /timeout/i.test(error?.message || '')
              ? 'timeout'
              : 'delivery',
      });
      throw Error('Não foi possível enviar o e-mail de recuperação.');
    }
  };
}
