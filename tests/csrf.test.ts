import { describe, expect, it } from 'vitest';
import { app } from '../server/app';
import type { Bindings } from '../server/types';
import { TEST_JWT_SECRET } from './helpers/auth';

function createEmptyMockD1(): D1Database {
  const stmt = {
    bind: () => stmt,
    raw: async () => [],
    all: async () => ({ results: [], success: true, meta: {} }),
    first: async () => null,
    run: async () => ({ results: [], success: true, meta: {} }),
  };
  return {
    prepare: () => stmt,
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;
}

describe('CSRF middleware ketat', () => {
  const env: Bindings = {
    DB: createEmptyMockD1(),
    JWT_SECRET: TEST_JWT_SECRET,
    APP_ENV: 'development',
  };

  it('menolak POST JSON dengan Origin asing (403) walau tanpa Sec-Fetch-Site', async () => {
    const res = await app.request(
      'http://localhost/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example',
        },
        body: JSON.stringify({}),
      },
      env
    );
    expect(res.status).toBe(403);
  });

  it('menolak POST JSON tanpa Origin dan tanpa Sec-Fetch-Site (fail closed 403)', async () => {
    const res = await app.request(
      'http://localhost/api/auth/logout',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      env
    );
    expect(res.status).toBe(403);
  });

  it('menolak POST form-urlencoded/text-plain dengan Origin asing (403)', async () => {
    for (const ct of ['application/x-www-form-urlencoded', 'text/plain']) {
      const res = await app.request(
        'http://localhost/api/auth/logout',
        {
          method: 'POST',
          headers: { 'Content-Type': ct, Origin: 'https://evil.example' },
          body: 'x=1',
        },
        env
      );
      expect(res.status).toBe(403);
    }
  });

  it('mengizinkan POST JSON dari same-origin', async () => {
    const res = await app.request(
      'http://localhost/api/auth/logout',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost',
          'Sec-Fetch-Site': 'same-origin',
        },
        body: JSON.stringify({}),
      },
      env
    );
    expect(res.status).toBe(200);
  });

  it('tidak memblokir GET lintas origin lewat CSRF (tetap dijaga autentikasi)', async () => {
    const res = await app.request(
      'http://localhost/api/auth/me',
      {
        method: 'GET',
        headers: { Origin: 'https://evil.example' },
      },
      env
    );
    expect(res.status).toBe(401);
  });
});
