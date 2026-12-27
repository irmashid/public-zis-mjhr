import { describe, expect, it } from 'vitest';
import { createActiveSessionRow, signTestSessionCookie, toSessionRawRow } from './helpers/auth';
import { app } from '../server/app';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

interface MockTransactionRow {
  id: number;
  receipt_number: string;
  hijri_year: string;
  zakat_type: 'uang' | 'beras' | 'mal';
  muzakki_count: number;
  zakat_money_amount: number;
  zakat_rice_amount: number;
  infaq_amount: number;
  total_money_due: number;
  amount_paid: number;
  change_amount: number;
  officer_id: number;
  officer_name: string;
  idempotency_key: string | null;
  deleted_at: string | null;
  deleted_by: number | null;
  created_at: string;
}

const FORBIDDEN_PUBLIC_FIELDS = [
  'id',
  'officerId',
  'officerName',
  'createdAt',
  'amountPaid',
  'changeAmount',
  'totalMoneyDue',
  'idempotencyKey',
  'deletedAt',
  'deletedBy',
] as const;

function toWibDateString(utcTimestamp: string): string {
  const iso = utcTimestamp.includes('T') ? utcTimestamp : `${utcTimestamp.replace(' ', 'T')}Z`;
  const wib = new Date(new Date(iso).getTime() + 7 * 60 * 60 * 1000);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function createMockD1(fixture: MockTransactionRow[]): D1Database {
  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const statement = {
      bind: (...values: unknown[]) => {
        boundValues = values;
        return statement;
      },
      raw: async () => {
        const lower = query.toLowerCase();

        // Auth middleware user lookup
        if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
          const sid = String(boundValues[0] ?? '');
          return [toSessionRawRow(createActiveSessionRow(1, sid))];
        }
        if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
          return [[1, 'admin', 'Admin Test', 'superadmin', 0]];
        }

        // resolveHijriYear / resolvePublicHijriYear
        if (lower.includes('from "zakat_settings"')) {
          if (lower.includes('where "zakat_settings"."hijri_year" = ?')) {
            const requested = String(boundValues[0] ?? '');
            return requested === '1448 H' ? [['1448 H']] : [];
          }
          return [['1448 H']];
        }

        // getDashboardSummary
        if (lower.includes('from "transactions"') && lower.includes('count(*)') && !lower.includes('group by')) {
          const active = fixture.filter((t) => t.deleted_at === null);
          const uangTotal = active
            .filter((t) => t.zakat_type === 'uang')
            .reduce((s, t) => s + t.zakat_money_amount, 0);
          const uangMuzakki = active
            .filter((t) => t.zakat_type === 'uang')
            .reduce((s, t) => s + t.muzakki_count, 0);
          const berasTotal = active
            .filter((t) => t.zakat_type === 'beras')
            .reduce((s, t) => s + t.zakat_rice_amount, 0);
          const berasMuzakki = active
            .filter((t) => t.zakat_type === 'beras')
            .reduce((s, t) => s + t.muzakki_count, 0);
          const malTotal = active
            .filter((t) => t.zakat_type === 'mal')
            .reduce((s, t) => s + t.zakat_money_amount, 0);
          const malMuzakki = active
            .filter((t) => t.zakat_type === 'mal')
            .reduce((s, t) => s + t.muzakki_count, 0);
          const infaqTotal = active.reduce((s, t) => s + t.infaq_amount, 0);
          const totalMuzakki = active.reduce((s, t) => s + t.muzakki_count, 0);
          return [
            [
              active.length,
              totalMuzakki,
              uangTotal,
              uangMuzakki,
              berasTotal,
              berasMuzakki,
              malTotal,
              malMuzakki,
              infaqTotal,
            ],
          ];
        }

        // getDashboardChart7Days
        if (lower.includes('from "transactions"') && lower.includes('group by')) {
          return [];
        }

        // recentTransactions (publicView vs privateView)
        if (lower.includes('from "transactions"') && lower.includes('order by') && lower.includes('limit')) {
          const active = fixture.filter((t) => t.deleted_at === null);
          const isPublicSelect = lower.includes("date(") && !lower.includes('"officer_name"');
          if (isPublicSelect) {
            return active.map((tx) => [
              tx.receipt_number,
              tx.hijri_year,
              tx.zakat_type,
              tx.muzakki_count,
              tx.zakat_money_amount,
              tx.zakat_rice_amount,
              tx.infaq_amount,
              toWibDateString(tx.created_at),
            ]);
          }
          // Private select(*) matching column order in src/db/schema.ts
          return active.map((tx) => [
            tx.id,
            tx.receipt_number,
            tx.hijri_year,
            tx.zakat_type,
            tx.muzakki_count,
            tx.zakat_money_amount,
            tx.zakat_rice_amount,
            tx.infaq_amount,
            tx.total_money_due,
            tx.amount_paid,
            tx.change_amount,
            tx.officer_id,
            tx.officer_name,
            tx.created_at,
            tx.deleted_at,
            tx.deleted_by,
            tx.idempotency_key,
          ]);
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

async function makeAdminCookie(): Promise<string> {
  return signTestSessionCookie(
    {
      id: 1,
      username: 'admin',
      fullName: 'Admin Test',
      role: 'superadmin',
      tv: 0,
    },
    { secret: TEST_SECRET }
  );
}

describe('Perlindungan paparan data di dashboard publik', () => {
  const fixture: MockTransactionRow[] = [
    {
      id: 7,
      receipt_number: 'ZKT-1448-0007',
      hijri_year: '1448 H',
      zakat_type: 'uang',
      muzakki_count: 2,
      zakat_money_amount: 100000,
      zakat_rice_amount: 0,
      infaq_amount: 25000,
      total_money_due: 125000,
      amount_paid: 150000,
      change_amount: 25000,
      officer_id: 99,
      officer_name: 'Petugas Rahasia',
      idempotency_key: 'idem-secret-0007',
      deleted_at: null,
      deleted_by: null,
      // 2026-03-20 18:30:00 UTC -> 2026-03-21 01:30:00 WIB
      created_at: '2026-03-20 18:30:00',
    },
  ];

  const makeEnv = (): Bindings => ({
    DB: createMockD1(fixture),
    JWT_SECRET: TEST_SECRET,
    APP_ENV: 'development',
  });

  it('GET /api/public/dashboard hanya mengembalikan proyeksi publik aman', async () => {
    const res = await app.request('/api/public/dashboard', {}, makeEnv());
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      summary: {
        uangTotal: number;
        uangMuzakki: number;
        berasTotal: number;
        berasMuzakki: number;
        malTotal: number;
        malMuzakki: number;
        infaqTotal: number;
      };
      pagination: { total: number };
      recentTransactions: Array<Record<string, unknown>>;
    };
    expect(body.pagination.total).toBe(1);
    expect(body.summary).toEqual({
      uangTotal: 100000,
      uangMuzakki: 2,
      berasTotal: 0,
      berasMuzakki: 0,
      malTotal: 0,
      malMuzakki: 0,
      infaqTotal: 25000,
    });
    expect(body.recentTransactions).toHaveLength(1);

    const row = body.recentTransactions[0];
    for (const forbidden of FORBIDDEN_PUBLIC_FIELDS) {
      expect(row).not.toHaveProperty(forbidden);
    }

    expect(Object.keys(row).sort()).toEqual(
      [
        'createdDate',
        'hijriYear',
        'infaqAmount',
        'muzakkiCount',
        'receiptNumber',
        'rowKey',
        'zakatMoneyAmount',
        'zakatRiceAmount',
        'zakatType',
      ].sort()
    );

    expect(typeof row.rowKey).toBe('string');
    expect(row.rowKey).toBe('1-0');
    expect(row.receiptNumber).toMatch(/^ZKT-\d{4}-\*+$/);
    expect(row.createdDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(row.createdDate).toBe('2026-03-21');

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('Fulan bin Fulan');
    expect(serialized).not.toContain('Petugas Rahasia');
    expect(serialized).not.toContain('0007');
  });

  it('GET /api/public/dashboard?page=21 ditolak 400 (batas pagination publik)', async () => {
    const res = await app.request('/api/public/dashboard?page=21', {}, makeEnv());
    expect(res.status).toBe(400);
  });

  it('GET /api/public/dashboard?pageSize=50 ditolak 400 (maksimal pageSize publik 20)', async () => {
    const res = await app.request('/api/public/dashboard?pageSize=50', {}, makeEnv());
    expect(res.status).toBe(400);
  });

  it('GET /api/public/dashboard?periode=1300%20H ditolak 404 jika tahun tidak ada di zakat_settings', async () => {
    const res = await app.request('/api/public/dashboard?periode=1300%20H', {}, makeEnv());
    expect(res.status).toBe(404);
  });

  it('getCanonicalOrigin selalu memakai APP_ORIGIN di produksi dan menolak HTTP/kosong', async () => {
    const { getCanonicalOrigin } = await import('../shared/publicOrigin');
    expect(
      getCanonicalOrigin(
        { APP_ENV: 'production', APP_ORIGIN: 'https://zis.masjid.id/' },
        'https://evil.example/api/og-ringkasan'
      )
    ).toBe('https://zis.masjid.id');
    expect(() =>
      getCanonicalOrigin(
        { APP_ENV: 'production', APP_ORIGIN: 'http://zis.masjid.id' },
        'https://zis.masjid.id'
      )
    ).toThrow();
    expect(() =>
      getCanonicalOrigin({ APP_ENV: 'production' }, 'https://zis.masjid.id')
    ).toThrow();
  });

  it('GET /api/dashboard privat tetap mengembalikan field lengkap', async () => {
    const cookie = await makeAdminCookie();
    const res = await app.request(
      '/api/dashboard',
      { headers: { Cookie: cookie } },
      makeEnv()
    );
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      summary: {
        uangTotal: number;
        uangMuzakki: number;
        berasTotal: number;
        berasMuzakki: number;
        malTotal: number;
        malMuzakki: number;
        infaqTotal: number;
      };
      pagination: { total: number };
      recentTransactions: Array<Record<string, unknown>>;
    };
    expect(body.pagination.total).toBe(1);
    expect(body.summary).toEqual({
      uangTotal: 100000,
      uangMuzakki: 2,
      berasTotal: 0,
      berasMuzakki: 0,
      malTotal: 0,
      malMuzakki: 0,
      infaqTotal: 25000,
    });
    expect(body.recentTransactions).toHaveLength(1);

    const row = body.recentTransactions[0];
    expect(row.id).toBe(7);
    expect(row.receiptNumber).toBe('ZKT-1448-0007');
    expect(row.officerId).toBe(99);
    expect(row.officerName).toBe('Petugas Rahasia');
    expect(row.createdAt).toBe('2026-03-20 18:30:00');
    expect(row.amountPaid).toBe(150000);
    expect(row.changeAmount).toBe(25000);
    expect(row.totalMoneyDue).toBe(125000);
  });
});
