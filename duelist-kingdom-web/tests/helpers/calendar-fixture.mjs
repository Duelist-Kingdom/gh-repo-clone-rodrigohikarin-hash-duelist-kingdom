import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { deflateSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { createAvalonAuth } from '../../lib/avalon-auth.mjs';
import { avalonApi } from '../../lib/avalon-api.mjs';
import { localD1 } from '../../scripts/local-d1.mjs';
export function png() {
  const crc = (b) => {
    let c = 0xffffffff;
    for (const v of b) {
      c ^= v;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (name, data) => {
    const type = Buffer.from(name),
      out = Buffer.alloc(data.length + 12);
    out.writeUInt32BE(data.length);
    type.copy(out, 4);
    data.copy(out, 8);
    out.writeUInt32BE(crc(Buffer.concat([type, data])), out.length - 4);
    return out;
  };
  const h = Buffer.alloc(13);
  h.writeUInt32BE(160, 0);
  h.writeUInt32BE(90, 4);
  h[8] = 8;
  h[9] = 2;
  const pixels = Buffer.alloc(481 * 90);
  for (let y = 0; y < 90; y++)
    for (let x = 0; x < 160; x++) {
      const n = y * 481 + 1 + x * 3;
      pixels[n] = 20 + x;
      pixels[n + 1] = 50 + y;
      pixels[n + 2] = 90;
    }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', h),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
export async function calendarFixture(origin = 'http://127.0.0.1:5173') {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of fs
    .readdirSync(new URL('../../drizzle/', import.meta.url))
    .filter((f) => f.endsWith('.sql'))
    .sort())
    sqlite.exec(
      fs
        .readFileSync(new URL('../../drizzle/' + file, import.meta.url), 'utf8')
        .replaceAll('--> statement-breakpoint', ''),
    );
  const objects = new Map();
  const bucket = {
    async put(key, bytes, options) {
      objects.set(key, {
        bytes: new Uint8Array(bytes),
        httpMetadata: options.httpMetadata,
      });
      return { etag: 'qa' };
    },
    async get(key) {
      const object = objects.get(key);
      return object
        ? { body: new Response(object.bytes).body, httpMetadata: object.httpMetadata }
        : null;
    },
    async delete(key) {
      objects.delete(key);
    },
  };
  const auth = createAvalonAuth(sqlite, {
    secret: randomBytes(48).toString('base64url'),
    baseURL: origin,
    local: true,
  });
  const context = { db: localD1(sqlite), auth, bucket };
  const call = (
    path,
    { actor, method = 'GET', body, bytes, headers = {}, requestOrigin = origin } = {},
  ) =>
    avalonApi(
      context,
      new Request(origin + path, {
        method,
        headers: {
          origin: requestOrigin,
          'content-type': 'application/json',
          'cf-connecting-ip': '192.0.2.90',
          ...(actor ? { cookie: actor.cookie } : {}),
          ...headers,
        },
        ...(body !== undefined
          ? { body: JSON.stringify(body) }
          : bytes
            ? { body: bytes }
            : {}),
      }),
    );
  const accounts = {};
  for (const name of ['owner', 'other', 'player']) {
    const r = await call('/api/avalon-auth/sign-up/email', {
      method: 'POST',
      body: {
        name: 'Demonstração ' + name,
        email: name + '@calendar.test',
        password: 'LocalCalendarTest!2026',
      },
    });
    if (!r.ok) throw Error(await r.text());
    const { user } = await r.json();
    accounts[name] = { user, cookie: r.headers.get('set-cookie').split(';')[0] };
  }
  for (const [store, owner, published] of [
    ['qa-a', 'owner', true],
    ['qa-b', 'other', false],
  ]) {
    sqlite
      .prepare('INSERT INTO stores(id,owner,data)VALUES(?,?,?)')
      .run(
        store,
        accounts[owner].user.id,
        JSON.stringify({
          name: store === 'qa-a' ? 'Loja de demonstração' : 'Loja privada',
          published,
        }),
      );
    sqlite
      .prepare('INSERT INTO store_members(store,user,role)VALUES(?,?,?)')
      .run(store, accounts[owner].user.id, 'owner');
  }
  return { sqlite, context, objects, call, accounts, png };
}
