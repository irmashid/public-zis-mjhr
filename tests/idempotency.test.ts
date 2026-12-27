import { describe, expect, it } from 'vitest';
import { createActiveSessionRow, signTestSessionCookie, toSessionRawRow } from './helpers/auth';
import { app } from '../server/app';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

interface StoredTx {
  id: number;
  receipt_number: string;
  hijri_year: string;
  zakat_type: string;
  muzakki_count: number;
  zakat_money_amount: number;
  zakat_rice_amount: number;
  infaq_amount: number;
  total_money_due: number;
  amount_paid: number;
  change_amount: number;
  officer_id: number;
  officer_name: string;
  created_at: string;
  deleted_at: string | null;
  deleted_by: number | null;
  idempotency_key: string | null;
}

function createIdempotencyMockD1() {
  const stored: StoredTx[] = [];
  const muzakkis: Array<{ id: number; transaction_id: number; name: string }> = [];
  let seq = 0;
  let counterCalls = 0;
  let nextTxId = 1;
  let nextMuzakkiId = 1;
  let simulateRaceOnNextInsert = false;

  const toTxArray = (t: StoredTx) => [
    t.id,
    t.receipt_number,
    t.hijri_year,
    t.zakat_type,
    t.muzakki_count,
    t.zakat_money_amount,
    t.zakat_rice_amount,
    t.infaq_amount,
    t.total_money_due,
    t.amount_paid,
    t.change_amount,
    t.officer_id,
    t.officer_name,
    t.created_at,
    t.deleted_at,
    t.deleted_by,
    t.idempotency_key,
  ];

  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const statement = {
      query,
      getBound: () => boundValues,
      bind: (...values: unknown[]) => {
        boundValues = values;
        return statement;
      },
      first: async () => {
        if (query.toLowerCase().includes('insert into receipt_counters')) {
          counterCalls += 1;
          seq += 1;
          return { last_seq: seq };
        }
        return null;
      },
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
          const sid = String(boundValues[0] ?? '');
          const userId = Number(sid.replace('test-sid-', '')) || 1;
          return [toSessionRawRow(createActiveSessionRow(userId, sid))];
        }
        if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
          const id = boundValues[0] as number;
          if (id === 2) return [[2, 'petugas2', 'Petugas Dua', 'petugas', 0]];
          return [[1, 'Irmashid', 'IRMASHID', 'superadmin', 0]];
        }
        if (lower.includes('from "zakat_settings"')) {
          return [[1, '1448 H', 50000, 3.5, '2026-01-01 00:00:00']];
        }
        if (
          lower.includes('from "transactions"') &&
          lower.includes('"idempotency_key" = ?')
        ) {
          const officerId = boundValues[0] as number;
          const key = boundValues[1] as string;
          const found = stored.find(
            (t) =>
              t.officer_id === officerId &&
              t.idempotency_key === key &&
              t.deleted_at === null
          );
          return found ? [toTxArray(found)] : [];
        }
        if (lower.includes('from "transaction_muzakkis"')) {
          const txId = boundValues[0] as number;
          return muzakkis
            .filter((m) => m.transaction_id === txId)
            .map((m) => [m.id, m.transaction_id, m.name]);
        }
        return [];
      },
      all: async () => ({ results: [], success: true, meta: {} }),
      run: async () => ({ results: [], success: true, meta: {} }),
    };
    return statement;
  };

  const db = {
    prepare: (query: string) => makePrepared(query),
    batch: async (stmts: Array<ReturnType<typeof makePrepared>>) => {
      const txStmt = stmts[1];
      const vals = txStmt.getBound();
      // receiptNumberSql memakai 2 parameter prefix (vals[0] dan vals[1]), sisanya kolom transaksi.
      const prefix = String(vals[0]);
      const hijriYear = vals[2] as string;
      const zakatType = vals[3] as string;
      const muzakkiCount = vals[4] as number;
      const zakatMoneyAmount = vals[5] as number;
      const zakatRiceAmount = vals[6] as number;
      const infaqAmount = vals[7] as number;
      const totalMoneyDue = vals[8] as number;
      const amountPaid = vals[9] as number;
      const changeAmount = vals[10] as number;
      const officerId = vals[11] as number;
      const officerName = vals[12] as string;
      const key = (vals[13] as string | null) ?? null;

      if (simulateRaceOnNextInsert) {
        simulateRaceOnNextInsert = false;
        throw new Error('UNIQUE constraint failed: transactions.idempotency_key');
      }

      if (key && stored.some((t) => t.officer_id === officerId && t.idempotency_key === key && t.deleted_at === null)) {
        throw new Error('UNIQUE constraint failed: transactions.officer_id, transactions.idempotency_key');
      }

      counterCalls += 1;
      seq += 1;
      const receiptNumber = `${prefix}${String(seq).padStart(4, '0')}`;

      const row: StoredTx = {
        id: nextTxId++,
        receipt_number: receiptNumber,
        hijri_year: hijriYear,
        zakat_type: zakatType,
        muzakki_count: muzakkiCount,
        zakat_money_amount: zakatMoneyAmount,
        zakat_rice_amount: zakatRiceAmount,
        infaq_amount: infaqAmount,
        total_money_due: totalMoneyDue,
        amount_paid: amountPaid,
        change_amount: changeAmount,
        officer_id: officerId,
        officer_name: officerName,
        created_at: '2026-01-01 00:00:00',
        deleted_at: null,
        deleted_by: null,
        idempotency_key: key,
      };
      stored.push(row);

      const muzStmt = stmts[2];
      const muzVals = muzStmt.getBound();
      const muzRow = {
        id: nextMuzakkiId++,
        transaction_id: row.id,
        name: muzVals[muzVals.length - 1] as string,
      };
      muzakkis.push(muzRow);

      return [
        { results: [], success: true, meta: {} },
        { results: [toTxArray(row)], success: true, meta: {} },
        { results: [[muzRow.id, muzRow.transaction_id, muzRow.name]], success: true, meta: {} },
      ];
    },
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return {
    db,
    stored,
    getCounterCalls: () => counterCalls,
    triggerRaceOnce: () => {
      simulateRaceOnNextInsert = true;
    },
  };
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

describe('idempotency_key pada POST /api/transactions', () => {
  it('mencegah transaksi ganda dan tidak menaikkan receipt_counters saat retry', async () => {
    const mock = createIdempotencyMockD1();
    const env: Bindings = { DB: mock.db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeCookie();
    const key = '11111111-2222-3333-4444-555555555555';

    const firstRes = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'uang',
          muzakkiNames: ['AHMAD'],
          amountPaid: 50000,
          idempotencyKey: key,
        }),
      },
      env
    );
    expect(firstRes.status).toBe(201);
    const firstBody = (await firstRes.json()) as {
      transaction: { receiptNumber: string };
      duplicate?: boolean;
    };
    expect(firstBody.transaction.receiptNumber).toBe('ZKT-1448-0001');
    expect(firstBody.duplicate).toBeUndefined();
    expect(firstBody.transaction).not.toHaveProperty('idempotencyKey');
    expect(firstBody.transaction).not.toHaveProperty('deletedAt');
    expect(firstBody.transaction).not.toHaveProperty('deletedBy');
    expect(mock.getCounterCalls()).toBe(1);

    // Retry dengan key yang sama -> 200 dengan transaksi yang sama, counter tidak naik
    const retryRes = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'uang',
          muzakkiNames: ['AHMAD'],
          amountPaid: 50000,
          idempotencyKey: key,
        }),
      },
      env
    );
    expect(retryRes.status).toBe(200);
    const retryBody = (await retryRes.json()) as {
      transaction: { receiptNumber: string };
      duplicate?: boolean;
    };
    expect(retryBody.transaction.receiptNumber).toBe('ZKT-1448-0001');
    expect(retryBody.duplicate).toBe(true);
    expect(mock.stored).toHaveLength(1);
    expect(mock.getCounterCalls()).toBe(1);

    // Key berbeda -> transaksi baru
    const secondRes = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost',
          'Idempotency-Key': 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'uang',
          muzakkiNames: ['BUDI'],
          amountPaid: 50000,
        }),
      },
      env
    );
    expect(secondRes.status).toBe(201);
    const secondBody = (await secondRes.json()) as {
      transaction: { receiptNumber: string };
    };
    expect(secondBody.transaction.receiptNumber).toBe('ZKT-1448-0002');
    expect(mock.stored).toHaveLength(2);
  });

  it('tetap berfungsi normal tanpa idempotencyKey', async () => {
    const mock = createIdempotencyMockD1();
    const env: Bindings = { DB: mock.db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeCookie();

    const res = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'uang',
          muzakkiNames: ['CITRA'],
          amountPaid: 50000,
        }),
      },
      env
    );
    expect(res.status).toBe(201);
    expect(mock.stored).toHaveLength(1);
  });

  it('menangani race condition UNIQUE pada idempotency_key dengan mengembalikan transaksi pertama', async () => {
    const mock = createIdempotencyMockD1();
    const env: Bindings = { DB: mock.db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeCookie();
    const key = '99999999-8888-7777-6666-555555555555';

    // Simpan baris transaksi lebih dulu seolah request paralel sudah selesai duluan
    mock.stored.push({
      id: 1,
      receipt_number: 'ZKT-1448-0001',
      hijri_year: '1448 H',
      zakat_type: 'uang',
      muzakki_count: 1,
      zakat_money_amount: 50000,
      zakat_rice_amount: 0,
      infaq_amount: 0,
      total_money_due: 50000,
      amount_paid: 50000,
      change_amount: 0,
      officer_id: 1,
      officer_name: 'IRMASHID',
      created_at: '2026-01-01 00:00:00',
      deleted_at: null,
      deleted_by: null,
      idempotency_key: key,
    });
    mock.triggerRaceOnce();

    // Paksa jalur UNIQUE catch dengan mensimulasikan insert yang bentrok di batch
    const raceRes = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'uang',
          muzakkiNames: ['AHMAD'],
          amountPaid: 50000,
          idempotencyKey: key,
        }),
      },
      env
    );
    expect(raceRes.status).toBe(200);
    const raceBody = (await raceRes.json()) as {
      transaction: { receiptNumber: string };
      duplicate?: boolean;
    };
    expect(raceBody.transaction.receiptNumber).toBe('ZKT-1448-0001');
    expect(raceBody.duplicate).toBe(true);
  });

  it('mengisolasi idempotency_key per officerId dan mengabaikan transaksi soft-deleted', async () => {
    const mock = createIdempotencyMockD1();
    const env: Bindings = { DB: mock.db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookieUser1 = await makeCookie();
    const cookieUser2 = await signTestSessionCookie(
      { id: 2, username: 'petugas2', fullName: 'Petugas Dua', role: 'petugas', tv: 0 },
      { secret: TEST_SECRET }
    );
    const sharedKey = '77777777-6666-5555-4444-333333333333';

    const res1 = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: { Cookie: cookieUser1, Origin: 'http://localhost', 'Content-Type': 'application/json' },
        body: JSON.stringify({ zakatType: 'uang', muzakkiNames: ['USER 1'], amountPaid: 50000, idempotencyKey: sharedKey }),
      },
      env
    );
    expect(res1.status).toBe(201);

    // User 2 memakai key yang sama tidak boleh menerima transaksi milik User 1
    const res2 = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: { Cookie: cookieUser2, Origin: 'http://localhost', 'Content-Type': 'application/json' },
        body: JSON.stringify({ zakatType: 'uang', muzakkiNames: ['USER 2'], amountPaid: 50000, idempotencyKey: sharedKey }),
      },
      env
    );
    expect(res2.status).toBe(201);
    const body2 = (await res2.json()) as { duplicate?: boolean; transaction: { receiptNumber: string } };
    expect(body2.duplicate).toBeUndefined();
    expect(body2.transaction.receiptNumber).toBe('ZKT-1448-0002');
    expect(mock.stored).toHaveLength(2);

    // Jika transaksi User 1 di-soft-delete, key yang sama tidak mengembalikan snapshot terhapus
    mock.stored[0].deleted_at = '2026-01-02 00:00:00';
    const res1AfterDelete = await app.request(
      '/api/transactions',
      {
        method: 'POST',
        headers: { Cookie: cookieUser1, Origin: 'http://localhost', 'Content-Type': 'application/json' },
        body: JSON.stringify({ zakatType: 'uang', muzakkiNames: ['USER 1 RETRY'], amountPaid: 50000, idempotencyKey: sharedKey }),
      },
      env
    );
    expect(res1AfterDelete.status).toBe(201);
    const body1AfterDelete = (await res1AfterDelete.json()) as { duplicate?: boolean; transaction: { receiptNumber: string } };
    expect(body1AfterDelete.duplicate).toBeUndefined();
    expect(body1AfterDelete.transaction.receiptNumber).toBe('ZKT-1448-0003');
  });
});
