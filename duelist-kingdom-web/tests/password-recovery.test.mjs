import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createAvalonAuth } from '../lib/avalon-auth.mjs';
import { avalonApi } from '../lib/avalon-api.mjs';
import { localD1 } from '../scripts/local-d1.mjs';
import { recoveryConfigured, recoveryMailer } from '../lib/recovery-email.mjs';
function setup(enabled = true) {
  const sql = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync(new URL('../drizzle/', import.meta.url))
    .filter((f) => f.endsWith('.sql'))
    .sort())
    sql.exec(
      fs
        .readFileSync(new URL('../drizzle/' + file, import.meta.url), 'utf8')
        .replaceAll('--> statement-breakpoint', ''),
    );
  const sent = [],
    origin = 'http://127.0.0.1:5173';
  const auth = createAvalonAuth(sql, {
    secret: randomBytes(48).toString('base64url'),
    baseURL: origin,
    local: true,
    ...(enabled ? { sendResetPassword: async (data) => sent.push(data) } : {}),
  });
  const context = { auth, db: localD1(sql) };
  const call = (path, body, headers = {}) =>
    avalonApi(
      context,
      new Request(origin + '/api/avalon-auth/' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          'cf-connecting-ip': '192.0.2.84',
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    );
  return { sql, sent, call };
}
test('Recuperação: link único, expiração, nova senha, sessões revogadas e identidade preservada', async () => {
  const { sql, sent, call } = setup();
  const oldPassword = 'SenhaAntiga!2026',
    newPassword = 'NovaSenhaSegura!2026',
    email = 'recuperacao@avalon.test';
  const signup = await call('sign-up/email', {
    name: 'Jogador fictício',
    email,
    password: oldPassword,
  });
  const account = (await signup.json()).user,
    cookie = signup.headers.get('set-cookie').split(';')[0];
  const response = await call('request-password-reset', {
    email: '  RECUPERACAO@AVALON.TEST  ',
  });
  assert.equal(response.status, 200);
  const generic = await response.json();
  assert.equal(sent.length, 1);
  assert.ok(!JSON.stringify(generic).includes(sent[0].token));
  const unknown = await call('request-password-reset', { email: 'ausente@avalon.test' });
  assert.deepEqual(await unknown.json(), generic);
  assert.equal(sent.length, 1);
  const expires = sql
    .prepare('SELECT expiresAt FROM avalon_verification WHERE identifier LIKE ?')
    .get('reset-password:%').expiresAt;
  const expiry = new Date(expires).getTime();
  assert.ok(
    expiry - Date.now() > 14 * 60 * 1000 && expiry - Date.now() <= 15 * 60 * 1000,
  );
  const changed = await call('reset-password', { token: sent[0].token, newPassword });
  assert.equal(changed.status, 200);
  assert.equal(
    sql.prepare('SELECT count(*) n FROM avalon_session WHERE userId=?').get(account.id).n,
    0,
  );
  assert.equal((await call('get-session', undefined, { cookie })).status, 200);
  assert.equal(await (await call('get-session', undefined, { cookie })).json(), null);
  assert.equal(
    (await call('sign-in/email', { email, password: oldPassword })).status,
    401,
  );
  const login = await call('sign-in/email', { email, password: newPassword });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.id, account.id);
  assert.equal(
    (
      await call('reset-password', {
        token: sent[0].token,
        newPassword: 'OutraSenha!2026',
      })
    ).status,
    400,
  );
  await call('request-password-reset', { email });
  assert.equal(sent.length, 2);
  sql
    .prepare('UPDATE avalon_verification SET expiresAt=0 WHERE identifier=?')
    .run('reset-password:' + sent[1].token);
  assert.equal(
    (
      await call('reset-password', {
        token: sent[1].token,
        newPassword: 'OutraSenha!2026',
      })
    ).status,
    400,
  );
  sql.close();
});
test('Recuperação: sem configuração não promete envio; origem, campos, limites e abuso são barrados', async () => {
  let f = setup(false);
  assert.deepEqual(await (await f.call('recovery-config')).json(), { enabled: false });
  assert.equal(
    (await f.call('request-password-reset', { email: 'a@avalon.test' })).status,
    503,
  );
  f.sql.close();
  f = setup();
  const { call, sql } = f;
  assert.equal(
    (
      await call(
        'request-password-reset',
        { email: 'a@avalon.test' },
        { origin: 'https://evil.invalid' },
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call('request-password-reset', {
        email: 'a@avalon.test',
        redirectTo: 'https://evil.invalid',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call('reset-password?token=secret', {
        newPassword: 'SenhaGrande!2026',
        token: 'a'.repeat(24),
      })
    ).status,
    400,
  );
  assert.equal(
    (await call('reset-password', { newPassword: 'curta', token: 'a'.repeat(24) }))
      .status,
    400,
  );
  assert.equal(
    (await call('reset-password', { newPassword: 'SenhaGrande!2026', token: 'bad' }))
      .status,
    400,
  );
  for (let i = 0; i < 3; i++)
    assert.equal(
      (await call('request-password-reset', { email: 'ausente@avalon.test' })).status,
      200,
    );
  assert.equal(
    (await call('request-password-reset', { email: 'ausente@avalon.test' })).status,
    429,
  );
  sql.close();
});
test('E-mail de recuperação: destino fixo, segredo no servidor, fragmento no link e nenhum envio sem configuração', async () => {
  assert.equal(recoveryConfigured({}), false);
  assert.equal(recoveryMailer({}), undefined);
  const env = {
    AVALON_BREVO_API_KEY: 'TEST_ONLY_API_KEY_NOT_REAL_2026',
    AVALON_MAIL_FROM: 'remetente@avalon.test',
    AVALON_AUTH_URL: 'https://avalon.test',
  };
  let captured;
  const send = recoveryMailer(env, {
    fetcher: async (url, opts) => {
      captured = { url, opts };
      return new Response(null, { status: 201 });
    },
  });
  await send({
    user: { email: 'jogador@avalon.test' },
    token: 'TEST_ONLY_TOKEN_1234567890',
  });
  assert.equal(captured.url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(captured.opts.redirect, 'manual');
  const b = JSON.parse(captured.opts.body);
  assert.deepEqual(b.to, [{ email: 'jogador@avalon.test' }]);
  assert.ok(b.textContent.includes('https://avalon.test/redefinir-senha#token='));
  assert.ok(!b.textContent.includes('/reset-password/'));
  assert.ok(!captured.opts.body.includes(env.AVALON_BREVO_API_KEY));
});

test('Um envio aceito não é repetido nem tratado como falha se o corpo já foi liberado', async () => {
  let calls = 0;
  const send = recoveryMailer(
    {
      AVALON_BREVO_API_KEY: 'TEST_ONLY_KEY_NEVER_REAL_12345',
      AVALON_MAIL_FROM: 'remetente@avalon.test',
    },
    {
      fetcher: async () => {
        calls++;
        return {
          ok: true,
          status: 201,
          body: {
            cancel: async () => {
              throw Error('already closed');
            },
          },
        };
      },
    },
  );
  await assert.doesNotReject(
    send({
      user: { email: 'destinatario@avalon.test' },
      token: 'TEST_ONLY_TOKEN_1234567890',
    }),
  );
  assert.equal(calls, 1);
});

test('O envio resolve fetch no contexto atual do runtime e preserva sua vinculação', async () => {
  const original = globalThis.fetch;
  const send = recoveryMailer({
    AVALON_BREVO_API_KEY: 'TEST_ONLY_KEY_NEVER_REAL_12345',
    AVALON_MAIL_FROM: 'remetente@avalon.test',
  });
  let calls = 0;
  try {
    globalThis.fetch = async function () {
      assert.equal(this, globalThis);
      calls++;
      return new Response(null, { status: 201 });
    };
    await send({
      user: { email: 'destinatario@avalon.test' },
      token: 'TEST_ONLY_TOKEN_1234567890',
    });
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('Redirecionamento do provedor é recusado sem seguir o destino nem repetir o envio', async () => {
  let calls = 0;
  const send = recoveryMailer(
    {
      AVALON_BREVO_API_KEY: 'TEST_ONLY_KEY_NEVER_REAL_12345',
      AVALON_MAIL_FROM: 'remetente@avalon.test',
    },
    {
      fetcher: async (url, opts) => {
        calls++;
        assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
        assert.equal(opts.redirect, 'manual');
        return new Response(null, {
          status: 302,
          headers: { location: 'https://evil.invalid' },
        });
      },
    },
  );
  await assert.rejects(
    send({
      user: { email: 'destinatario@avalon.test' },
      token: 'TEST_ONLY_TOKEN_1234567890',
    }),
  );
  assert.equal(calls, 1);
});
