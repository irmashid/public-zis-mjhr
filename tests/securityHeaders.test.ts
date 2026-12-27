import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { app } from '../server/app';
import { SECURITY_HEADERS } from '../shared/securityHeaders';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

function createMinimalMockD1(): D1Database {
  const makePrepared = (query: string) => {
    const statement = {
      bind: () => statement,
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "zakat_settings"')) return [['1448 H']];
        if (lower.includes('count(*)') && !lower.includes('group by')) {
          return [[0, 0, 0, 0, 0, 0, 0, 0, 0]];
        }
        return [];
      },
      all: async () => ({ results: [], success: true, meta: {} }),
      first: async () => null,
      run: async () => ({ results: [], success: true, meta: {} }),
    };
    return statement;
  };

  return {
    prepare: (query: string) => makePrepared(query),
    batch: async () => [],
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;
}

function assertSecurityHeaders(res: Response, label: string) {
  expect(res.headers.get('X-Content-Type-Options'), `${label} nosniff`).toBe('nosniff');
  expect(res.headers.get('X-Frame-Options'), `${label} XFO`).toBe('DENY');
  expect(res.headers.get('Strict-Transport-Security'), `${label} HSTS`).toBe(
    'max-age=31536000; includeSubDomains'
  );
  expect(res.headers.get('Cross-Origin-Opener-Policy'), `${label} COOP`).toBe('same-origin');
  expect(res.headers.get('Cross-Origin-Resource-Policy'), `${label} CORP`).toBe('same-origin');
  const csp = res.headers.get('Content-Security-Policy') ?? '';
  expect(csp, `${label} CSP frame-ancestors`).toContain("frame-ancestors 'none'");
  expect(csp, `${label} CSP object-src`).toContain("object-src 'none'");
  expect(csp, `${label} CSP tanpa Google Fonts stylesheet`).not.toContain('fonts.googleapis.com');
  expect(csp, `${label} CSP tanpa Google Fonts static`).not.toContain('fonts.gstatic.com');
}

describe('Header keamanan pada respons API & sinkronisasi public/_headers', () => {
  const makeEnv = (): Bindings => ({
    DB: createMinimalMockD1(),
    JWT_SECRET: TEST_SECRET,
    APP_ENV: 'development',
  });

  it('menerapkan header keamanan pada GET /api/public/dashboard (200)', async () => {
    const res = await app.request('/api/public/dashboard', {}, makeEnv());
    expect(res.status).toBe(200);
    assertSecurityHeaders(res, 'public/dashboard');
  });

  it('menerapkan header keamanan pada GET /api/auth/me tanpa cookie (401)', async () => {
    const res = await app.request('/api/auth/me', {}, makeEnv());
    expect(res.status).toBe(401);
    assertSecurityHeaders(res, 'auth/me 401');
  });

  it('menerapkan header keamanan pada POST lintas origin yang ditolak CSRF (403)', async () => {
    const res = await app.request(
      '/api/auth/logout',
      {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
      },
      makeEnv()
    );
    expect(res.status).toBe(403);
    assertSecurityHeaders(res, 'CSRF 403');
  });

  it('menerapkan header keamanan pada route tidak ditemukan (404)', async () => {
    const res = await app.request('/api/tidak-ada', {}, makeEnv());
    expect(res.status).toBe(404);
    assertSecurityHeaders(res, '404');
  });

  it('menjaga sinkronisasi identik antara public/_headers dan SECURITY_HEADERS', () => {
    const headersPath = resolve(process.cwd(), 'public/_headers');
    const content = readFileSync(headersPath, 'utf-8');
    const lines = content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#') && !line.startsWith('/*'));

    const parsed: Record<string, string> = {};
    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      expect(colonIdx, `Baris tidak valid di _headers: ${line}`).toBeGreaterThan(0);
      const key = line.slice(0, colonIdx).trim();
      const value = line.slice(colonIdx + 1).trim();
      parsed[key] = value;
    }

    expect(Object.keys(parsed).sort()).toEqual(Object.keys(SECURITY_HEADERS).sort());
    for (const [key, expectedValue] of Object.entries(SECURITY_HEADERS)) {
      expect(parsed[key], `Header ${key} tidak sinkron`).toBe(expectedValue);
    }
  });
});
