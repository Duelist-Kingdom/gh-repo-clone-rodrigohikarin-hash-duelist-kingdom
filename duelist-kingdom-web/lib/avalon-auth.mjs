import { betterAuth } from 'better-auth';
import { randomUUID } from 'node:crypto';
import { recoveryMailer } from './recovery-email.mjs';

export function createAvalonAuth(
  database,
  {
    secret,
    baseURL,
    local = false,
    googleClientId,
    googleClientSecret,
    sendResetPassword,
    backgroundTask,
    ipAddressHeaders = ['cf-connecting-ip'],
  } = {},
) {
  if (typeof secret !== 'string' || secret.length < 32)
    throw Error('Configure AVALON_AUTH_SECRET no servidor.');
  const origin = new URL(baseURL).origin;
  if (
    !origin.startsWith('https://') &&
    !(local && new URL(origin).hostname === '127.0.0.1')
  )
    throw Error('A autenticação exige HTTPS.');
  return betterAuth({
    appName: 'Avalon',
    database,
    secret,
    baseURL: origin,
    basePath: '/api/avalon-auth',
    trustedOrigins: [origin],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 15 * 60,
      revokeSessionsOnPasswordReset: true,
      ...(sendResetPassword ? { sendResetPassword } : {}),
    },
    user: { modelName: 'avalon_user' },
    socialProviders: googleConfigured(googleClientId, googleClientSecret)
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            prompt: 'select_account',
            accessType: 'online',
            includeGrantedScopes: false,
          },
        }
      : {},
    account: {
      modelName: 'avalon_account',
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        disableImplicitLinking: true,
        allowDifferentEmails: false,
        updateUserInfoOnLink: false,
        trustedProviders: [],
      },
    },
    onAPIError: { errorURL: origin + '/entrar?google=erro' },
    verification: { modelName: 'avalon_verification' },
    session: {
      modelName: 'avalon_session',
      expiresIn: 60 * 60 * 24,
      updateAge: 60 * 60,
      cookieCache: { enabled: false },
    },
    advanced: {
      ...(backgroundTask ? { backgroundTasks: { handler: backgroundTask } } : {}),
      useSecureCookies: !local,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: !local },
      database: { generateId: () => randomUUID() },
      ipAddress: { ipAddressHeaders },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'avalon_rate_limit',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 3 },
        '/sign-in/social': { window: 60, max: 10 },
        '/link-social': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: 3 },
        '/reset-password': { window: 60, max: 5 },
      },
    },
  });
}

export function googleConfigured(id, secret) {
  return (
    typeof id === 'string' &&
    /^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(id) &&
    typeof secret === 'string' &&
    secret.length > 0
  );
}

const cache = new WeakMap();
export function hostedAuth(env, backgroundTask) {
  let auth = cache.get(env.DB);
  if (!auth || (backgroundTask && !auth.options.advanced?.backgroundTasks)) {
    auth = createAvalonAuth(env.DB, {
      secret: env.AVALON_AUTH_SECRET,
      ipAddressHeaders: env.VERCEL ? ['x-forwarded-for'] : ['cf-connecting-ip'],
      local: env.AVALON_LOCAL === '1' && env.NODE_ENV !== 'production' && !env.VERCEL,
      googleClientId: env.AVALON_GOOGLE_CLIENT_ID,
      googleClientSecret: env.AVALON_GOOGLE_CLIENT_SECRET,
      sendResetPassword: recoveryMailer(env),
      backgroundTask,
      baseURL:
        env.AVALON_AUTH_URL ||
        'https://duel-arena-tcg-hikari.rodrigohikarin.chatgpt.site',
    });
    cache.set(env.DB, auth);
  }
  return auth;
}

export async function authenticatedRequest(auth, request, { optional = false } = {}) {
  const url = new URL(request.url);
  if (
    !['GET', 'HEAD'].includes(request.method) &&
    request.headers.get('origin') !== url.origin
  )
    return { response: Response.json({ error: 'Origem inválida.' }, { status: 403 }) };
  // Nenhum ID recebido do navegador ou da identidade anterior é usado como credencial.
  const session = await auth.api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  });
  if (!session && !optional)
    return {
      response: Response.json(
        { error: 'Entre com sua conta Avalon.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      ),
    };
  if (
    session &&
    request.headers.has('x-avalon-account') &&
    request.headers.get('x-avalon-account') !== session.user.id
  )
    return {
      response: Response.json(
        { error: 'A conta mudou. Entre novamente.' },
        { status: 409, headers: { 'Cache-Control': 'no-store' } },
      ),
    };
  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()])
    if (name.startsWith('oai-authenticated-user-') || name.startsWith('x-avalon-user'))
      headers.delete(name);
  if (session) {
    headers.set('oai-authenticated-user-id', session.user.id);
    headers.set('oai-authenticated-user-email', session.user.email);
  }
  return {
    request: new Request(request.url, {
      method: request.method,
      headers,
      ...(!['GET', 'HEAD'].includes(request.method)
        ? { body: request.body, duplex: 'half' }
        : {}),
    }),
    user: session?.user || null,
  };
}

export async function withAvalon(env, request, handler, options) {
  try {
    const identity = await authenticatedRequest(hostedAuth(env), request, options);
    return identity.response || (await handler(identity.request, identity.user));
  } catch (error) {
    console.error('avalon-auth failure:', error.name);
    return Response.json(
      { error: 'Não foi possível validar sua conta. Tente novamente.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

const authEndpoints = new Set([
  '/ok',
  '/sign-up/email',
  '/sign-in/email',
  '/sign-out',
  '/get-session',
  '/update-user',
  '/change-password',
  '/revoke-sessions',
  '/providers',
  '/sign-in/social',
  '/link-social',
  '/callback/google',
  '/recovery-config',
  '/request-password-reset',
  '/reset-password',
]);
export async function handleAvalonAuth(auth, request) {
  const url = new URL(request.url),
    path = url.pathname.replace('/api/avalon-auth', '');
  if (!authEndpoints.has(path))
    return Response.json({ error: 'Operação não disponível.' }, { status: 404 });
  const googleEnabled = !!auth.options.socialProviders?.google;
  const recoveryEnabled =
    typeof auth.options.emailAndPassword?.sendResetPassword === 'function';
  if (path === '/recovery-config' && request.method === 'GET')
    return Response.json(
      { enabled: recoveryEnabled },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  if (path === '/providers' && request.method === 'GET')
    return Response.json({ googleEnabled }, { headers: { 'Cache-Control': 'no-store' } });
  if (path === '/callback/google') {
    if (request.method !== 'GET')
      return Response.json({ error: 'Método não permitido.' }, { status: 405 });
    if (!googleEnabled)
      return Response.json(
        { error: 'O acesso Google aguarda configuração.' },
        { status: 503 },
      );
    // OAuth state, PKCE, nonce and the cookie binding are validated by Better Auth.
    const callback = await auth.handler(
      new Request(request.url, { method: 'GET', headers: request.headers }),
    );
    const headers = new Headers(callback.headers);
    headers.set('Cache-Control', 'no-store');
    return new Response(callback.body, { status: callback.status, headers });
  }
  if (request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin)
      return Response.json({ error: 'Origem inválida.' }, { status: 403 });
    if (Number(request.headers.get('content-length')) > 10000)
      return Response.json({ error: 'Solicitação grande demais.' }, { status: 413 });
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 10000)
      return Response.json({ error: 'Solicitação grande demais.' }, { status: 413 });
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: 'Dados inválidos.' }, { status: 400 });
    }
    const keys = {
      '/sign-up/email': ['name', 'email', 'password'],
      '/sign-in/email': ['email', 'password', 'rememberMe'],
      '/update-user': ['name'],
      '/change-password': ['newPassword', 'currentPassword', 'revokeOtherSessions'],
      '/sign-out': [],
      '/revoke-sessions': [],
      '/sign-in/social': ['provider'],
      '/link-social': ['provider'],
      '/request-password-reset': ['email'],
      '/reset-password': ['newPassword', 'token'],
    }[path];
    if (
      !body ||
      Array.isArray(body) ||
      typeof body !== 'object' ||
      !keys ||
      Object.keys(body).some((k) => !keys.includes(k))
    )
      return Response.json(
        { error: 'A solicitação contém campos não permitidos.' },
        { status: 400 },
      );
    if (
      body.name !== undefined &&
      (typeof body.name !== 'string' ||
        body.name.trim().length < 2 ||
        body.name.trim().length > 80)
    )
      return Response.json(
        { error: 'Informe um nome de 2 a 80 caracteres.' },
        { status: 400 },
      );
    if (['/request-password-reset', '/reset-password'].includes(path)) {
      if (!recoveryEnabled)
        return Response.json(
          { error: 'A recuperação por e-mail aguarda ativação pela administração.' },
          { status: 503, headers: { 'Cache-Control': 'no-store' } },
        );
      if (url.search)
        return Response.json({ error: 'Parâmetros não permitidos.' }, { status: 400 });
      if (path === '/request-password-reset') {
        if (
          typeof body.email !== 'string' ||
          body.email.length > 320 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
        )
          return Response.json({ error: 'Informe um e-mail válido.' }, { status: 400 });
        body.email = body.email.trim().toLowerCase();
      } else if (
        typeof body.token !== 'string' ||
        !/^[A-Za-z0-9_-]{20,256}$/.test(body.token) ||
        typeof body.newPassword !== 'string' ||
        body.newPassword.length < 12 ||
        body.newPassword.length > 128
      )
        return Response.json(
          { error: 'Confira o link e use uma senha de 12 a 128 caracteres.' },
          { status: 400 },
        );
    }
    if (['/sign-in/social', '/link-social'].includes(path)) {
      if (body.provider !== 'google')
        return Response.json({ error: 'Provedor não permitido.' }, { status: 400 });
      if (!googleEnabled)
        return Response.json(
          { error: 'O acesso Google aguarda configuração.' },
          { status: 503 },
        );
      if (path === '/link-social') {
        const identity = await authenticatedRequest(
          auth,
          new Request(request.url, {
            method: 'POST',
            headers: request.headers,
            body: raw,
          }),
        );
        if (identity.response) return identity.response;
      }
      const link = path === '/link-social';
      request = new Request(request.url, {
        method: 'POST',
        headers: request.headers,
        body: JSON.stringify({
          provider: 'google',
          disableRedirect: true,
          callbackURL: url.origin + (link ? '/conta?google=vinculado' : '/conta'),
          errorCallbackURL:
            url.origin + (link ? '/conta?google=erro' : '/entrar?google=erro'),
        }),
      });
    } else
      request = new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: ['/request-password-reset', '/reset-password'].includes(path)
          ? JSON.stringify(body)
          : raw,
      });
  } else if (request.method !== 'GET' || !['/ok', '/get-session'].includes(path))
    return Response.json({ error: 'Método não permitido.' }, { status: 405 });
  const response = await auth.handler(request);
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'no-store');
  if (response.ok && headers.get('content-type')?.includes('application/json')) {
    const data = await response.json();
    // O navegador recebe a sessão apenas por cookie HttpOnly; os tokens não são usados pela interface.
    const strip = (value) => {
      if (!value || typeof value !== 'object') return;
      for (const key of Object.keys(value)) {
        if (['token', 'accessToken', 'refreshToken', 'idToken'].includes(key))
          delete value[key];
        else strip(value[key]);
      }
    };
    strip(data);
    headers.delete('content-length');
    return new Response(JSON.stringify(data), { status: response.status, headers });
  }
  return new Response(response.body, { status: response.status, headers });
}
