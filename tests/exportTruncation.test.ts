import { describe, expect, it } from 'vitest';
import { createActiveSessionRow, signTestSessionCookie, toSessionRawRow } from './helpers/auth';
import { app } from '../server/app';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

function makeRows(count: number) {
  return Array.from({ length: count }, (_, idx) => {
    const id = count - idx;
    return [
      id,
      `ZKT-1448-${String(id).padStart(4, '0')}`,
      '1448 H',
      'uang',
      1,
      50000,
      0,
      0,
      50000,
      50000,
      0,
      1,
      'IRMASHID',
      '2026-01-01 00:00:00',
      null,
      null,
      null,
    ];
  });
}

function createExportMockD1(totalRows: number): D1Database {
  const allRows = makeRows(totalRows);

  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const statement = {
      bind: (...values: unknown[]) => {
        boundValues = values;
        return statement;
      },
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
          const sid = String(boundValues[0] ?? '');
          const userId = Number(sid.replace('test-sid-', '')) || 1;
          return [toSessionRawRow(createActiveSessionRow(userId, sid))];
        }
        if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
          return [[1, 'Irmashid', 'IRMASHID', 'superadmin', 0]];
        }
        if (lower.includes('from "transactions"')) {
          const limit = boundValues[boundValues.length - 1];
          if (typeof limit === 'number') {
            return allRows.slice(0, limit);
          }
          return allRows;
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

async function makeCookie(): Promise<string> {
  return signTestSessionCookie(
    {
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 0,
    },
    { secret: TEST_SECRET }
  );
}

describe('GET /api/transactions?all=true truncation flag', () => {
  it('mengembalikan truncated: false ketika jumlah baris tepat 5000', async () => {
    const env: Bindings = { DB: createExportMockD1(5000), JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeCookie();

    const res = await app.request('/api/transactions?all=true', { headers: { Cookie: cookie } }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      transactions: unknown[];
      truncated: boolean;
      maxExportRows: number;
    };
    expect(body.truncated).toBe(false);
    expect(body.maxExportRows).toBe(5000);
    expect(body.transactions).toHaveLength(5000);
  });

  it('mengembalikan truncated: true dan memotong ke 5000 ketika data melebihi batas', async () => {
    const env: Bindings = { DB: createExportMockD1(5001), JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeCookie();

    const res = await app.request('/api/transactions?all=true', { headers: { Cookie: cookie } }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      transactions: unknown[];
      truncated: boolean;
      maxExportRows: number;
    };
    expect(body.truncated).toBe(true);
    expect(body.maxExportRows).toBe(5000);
    expect(body.transactions).toHaveLength(5000);
  });
});
