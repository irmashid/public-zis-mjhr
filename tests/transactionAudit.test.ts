import { describe, expect, it } from 'vitest';
import {
  createActiveSessionRow,
  signTestSessionCookie,
  signTestStepUpToken,
  toSessionRawRow,
} from './helpers/auth';
import { app } from '../server/app';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

interface MockAuditInsert {
  transactionId: number;
  receiptNumber: string;
  action: string;
  changedBy: number;
  changedByName: string;
  beforeJson: string;
  afterJson: string | null;
}

function createAuditMockD1() {
  const audits: MockAuditInsert[] = [];
  const batchSizes: number[] = [];

  const txRow = {
    id: 10,
    receipt_number: 'ZKT-1448-0010',
    hijri_year: '1448 H',
    zakat_type: 'mal',
    muzakki_count: 1,
    zakat_money_amount: 500000,
    zakat_rice_amount: 0,
    infaq_amount: 0,
    total_money_due: 500000,
    amount_paid: 500000,
    change_amount: 0,
    officer_id: 1,
    officer_name: 'IRMASHID',
    created_at: '2026-01-01 00:00:00',
    deleted_at: null,
    deleted_by: null,
  };

  const muzakkiRows = [['H. AHMAD']];

  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const statement = {
      query,
      getBound: () => boundValues,
      bind: (...values: unknown[]) => {
        boundValues = values;
        return statement;
      },
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
          const sid = String(boundValues[0] ?? '');
          return [toSessionRawRow(createActiveSessionRow(1, sid))];
        }
        if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
          return [[1, 'Irmashid', 'IRMASHID', 'superadmin', 0]];
        }
        if (lower.includes('from "transactions"') && lower.includes('where')) {
          return [
            [
              txRow.id,
              txRow.receipt_number,
              txRow.hijri_year,
              txRow.zakat_type,
              txRow.muzakki_count,
              txRow.zakat_money_amount,
              txRow.zakat_rice_amount,
              txRow.infaq_amount,
              txRow.total_money_due,
              txRow.amount_paid,
              txRow.change_amount,
              txRow.officer_id,
              txRow.officer_name,
              txRow.created_at,
              txRow.deleted_at,
              txRow.deleted_by,
            ],
          ];
        }
        if (lower.includes('from "transaction_muzakkis"')) {
          return muzakkiRows;
        }
        if (lower.includes('from "zakat_settings"')) {
          return [[1, '1448 H', 50000, 3.5, '2026-01-01 00:00:00']];
        }
        return [];
      },
      all: async () => ({ results: [], success: true, meta: {} }),
      first: async () => null,
      run: async () => ({ results: [], success: true, meta: {} }),
    };
    return statement;
  };

  const db = {
    prepare: (query: string) => makePrepared(query),
    batch: async (stmts: Array<ReturnType<typeof makePrepared>>) => {
      batchSizes.push(stmts.length);
      return stmts.map((stmt) => {
        const lower = stmt.query.toLowerCase();
        const vals = stmt.getBound();
        if (lower.startsWith('insert into "transaction_audits"')) {
          audits.push({
            transactionId: vals[0] as number,
            receiptNumber: vals[1] as string,
            action: vals[2] as string,
            changedBy: vals[3] as number,
            changedByName: vals[4] as string,
            beforeJson: vals[5] as string,
            afterJson: (vals[6] as string | null) ?? null,
          });
          return { results: [], success: true, meta: {} };
        }
        if (lower.startsWith('update "transactions"') && lower.includes('deleted_at')) {
          return { results: [[txRow.id]], success: true, meta: {} };
        }
        if (lower.startsWith('update "transactions"')) {
          return {
            results: [
              [
                txRow.id,
                txRow.receipt_number,
                txRow.hijri_year,
                vals[0],
                vals[1],
                vals[2],
                vals[3],
                vals[4],
                vals[5],
                vals[6],
                vals[7],
                txRow.officer_id,
                txRow.officer_name,
                txRow.created_at,
                null,
                null,
              ],
            ],
            success: true,
            meta: {},
          };
        }
        if (lower.startsWith('insert into "transaction_muzakkis"')) {
          return { results: [[99, txRow.id, vals[1]]], success: true, meta: {} };
        }
        return { results: [], success: true, meta: {} };
      });
    },
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return { db, audits, batchSizes };
}

async function makeSuperadminCookie(): Promise<string> {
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

describe('transaction_audits (jejak audit edit & hapus transaksi)', () => {
  it('mencatat before/after JSON secara atomik saat PUT /api/transactions/:id', async () => {
    const { db, audits, batchSizes } = createAuditMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeSuperadminCookie();
    const stepUpToken = await signTestStepUpToken({ id: 1, tv: 0 }, { secret: TEST_SECRET });

    const res = await app.request(
      '/api/transactions/10',
      {
        method: 'PUT',
        headers: {
          Cookie: cookie,
          'X-Step-Up-Token': stepUpToken,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          zakatType: 'mal',
          muzakkiNames: ['H. AHMAD REVISI'],
          zakatMoneyAmount: 50000,
          zakatRiceAmount: 0,
          infaqAmount: 0,
          amountPaid: 50000,
        }),
      },
      env
    );

    expect(res.status).toBe(200);
    // update tx + delete muzakki + insert muzakki + insert audit dalam 1 batch
    expect(batchSizes).toEqual([4]);
    expect(audits).toHaveLength(1);
    expect(audits[0].action).toBe('update');
    expect(audits[0].transactionId).toBe(10);
    expect(audits[0].receiptNumber).toBe('ZKT-1448-0010');
    expect(audits[0].changedBy).toBe(1);
    expect(audits[0].changedByName).toBe('IRMASHID');

    const before = JSON.parse(audits[0].beforeJson) as {
      zakatMoneyAmount: number;
      muzakkiNames: string[];
    };
    const after = JSON.parse(audits[0].afterJson || '{}') as {
      zakatMoneyAmount: number;
      muzakkiNames: string[];
    };
    expect(before.zakatMoneyAmount).toBe(500000);
    expect(before.muzakkiNames).toEqual(['H. AHMAD']);
    expect(after.zakatMoneyAmount).toBe(50000);
    expect(after.muzakkiNames).toEqual(['H. AHMAD REVISI']);
  });

  it('mencatat before_json dan after_json null secara atomik saat DELETE /api/transactions/:id', async () => {
    const { db, audits, batchSizes } = createAuditMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };
    const cookie = await makeSuperadminCookie();
    const stepUpToken = await signTestStepUpToken({ id: 1, tv: 0 }, { secret: TEST_SECRET });

    const res = await app.request(
      '/api/transactions/10',
      {
        method: 'DELETE',
        headers: {
          Cookie: cookie,
          'X-Step-Up-Token': stepUpToken,
          Origin: 'http://localhost',
        },
      },
      env
    );

    expect(res.status).toBe(200);
    // soft delete + insert audit dalam 1 batch
    expect(batchSizes).toEqual([2]);
    expect(audits).toHaveLength(1);
    expect(audits[0].action).toBe('delete');
    expect(audits[0].afterJson).toBeNull();
    const before = JSON.parse(audits[0].beforeJson) as {
      zakatMoneyAmount: number;
      muzakkiNames: string[];
    };
    expect(before.zakatMoneyAmount).toBe(500000);
    expect(before.muzakkiNames).toEqual(['H. AHMAD']);
  });
});
