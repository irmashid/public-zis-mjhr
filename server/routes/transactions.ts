import { Hono } from 'hono';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import {
  receiptCounters,
  transactions,
  transactionMuzakkis,
  transactionAudits,
  zakatSettings,
} from '../../src/db/schema';
import {
  DEFAULT_MONEY_PER_MUZAKKI,
  DEFAULT_RICE_PER_MUZAKKI,
} from '../../shared/constants';
import {
  getReceiptPrefix,
  normalizeHijriYear,
  positiveIntIdParamSchema,
  transactionInputSchema,
  transactionsQuerySchema,
} from '../../shared/schemas';
import { calculateTransaction } from '../../shared/calculate';
import { isUniqueConstraintError } from '../lib/errors';
import { zValidate } from '../lib/validate';
import { authMiddleware, denyDemo, requireSuperadmin } from '../middleware/auth';
import { requireStepUp } from '../middleware/stepUp';
import type { AppEnv } from '../types';

function toPublicSafeTransactionResponse(tx: {
  id: number;
  receiptNumber: string;
  hijriYear: string;
  zakatType: 'uang' | 'beras' | 'mal';
  muzakkiCount: number;
  zakatMoneyAmount: number;
  zakatRiceAmount: number;
  infaqAmount: number;
  totalMoneyDue: number;
  amountPaid: number;
  changeAmount: number;
  officerId: number | null;
  officerName: string;
  createdAt: string;
}) {
  return {
    id: tx.id,
    receiptNumber: tx.receiptNumber,
    hijriYear: tx.hijriYear,
    zakatType: tx.zakatType,
    muzakkiCount: tx.muzakkiCount,
    zakatMoneyAmount: tx.zakatMoneyAmount,
    zakatRiceAmount: tx.zakatRiceAmount,
    infaqAmount: tx.infaqAmount,
    totalMoneyDue: tx.totalMoneyDue,
    amountPaid: tx.amountPaid,
    changeAmount: tx.changeAmount,
    officerId: tx.officerId,
    officerName: tx.officerName,
    createdAt: tx.createdAt,
  };
}

function buildTransactionSnapshot(
  tx: {
    zakatType: 'uang' | 'beras' | 'mal';
    muzakkiCount: number;
    zakatMoneyAmount: number;
    zakatRiceAmount: number;
    infaqAmount: number;
    totalMoneyDue: number;
    amountPaid: number;
    changeAmount: number;
  },
  muzakkiNames: string[]
) {
  return {
    zakatType: tx.zakatType,
    muzakkiCount: tx.muzakkiCount,
    muzakkiNames,
    zakatMoneyAmount: tx.zakatMoneyAmount,
    zakatRiceAmount: tx.zakatRiceAmount,
    infaqAmount: tx.infaqAmount,
    totalMoneyDue: tx.totalMoneyDue,
    amountPaid: tx.amountPaid,
    changeAmount: tx.changeAmount,
  };
}

async function findByIdempotencyKey(
  db: AppEnv['Variables']['db'],
  officerId: number,
  idempotencyKey: string
) {
  const [existing] = await db
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.officerId, officerId),
        eq(transactions.idempotencyKey, idempotencyKey),
        isNull(transactions.deletedAt)
      )
    )
    .limit(1);
  if (!existing) return null;

  const muzakkis = await db
    .select()
    .from(transactionMuzakkis)
    .where(eq(transactionMuzakkis.transactionId, existing.id));

  return { transaction: toPublicSafeTransactionResponse(existing), muzakkis };
}

export const transactionRoutes = new Hono<AppEnv>();

transactionRoutes.use('*', authMiddleware, denyDemo);

transactionRoutes.get('/', zValidate('query', transactionsQuerySchema), async (c) => {
  const db = c.get('db');
  const { search, zakatType, hijriYear, page, pageSize, all } = c.req.valid('query');

  const conditions = [isNull(transactions.deletedAt)];
  if (zakatType) {
    conditions.push(eq(transactions.zakatType, zakatType));
  }
  if (hijriYear) {
    conditions.push(eq(transactions.hijriYear, hijriYear));
  }
  if (search) {
    const escaped = search.replace(/[\\%_]/g, '\\$&');
    const pattern = `%${escaped}%`;
    const searchCond = or(
      sql`${transactions.receiptNumber} LIKE ${pattern} ESCAPE '\\'`,
      sql`${transactions.officerName} LIKE ${pattern} ESCAPE '\\'`,
      sql`EXISTS (SELECT 1 FROM ${transactionMuzakkis} WHERE ${transactionMuzakkis.transactionId} = ${transactions.id} AND ${transactionMuzakkis.name} LIKE ${pattern} ESCAPE '\\')`
    );
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = and(...conditions);

  if (all) {
    const EXPORT_MAX_ROWS = 5000;
    const rawRows = await db
      .select()
      .from(transactions)
      .where(whereClause)
      .orderBy(desc(transactions.id))
      .limit(EXPORT_MAX_ROWS + 1);

    const truncated = rawRows.length > EXPORT_MAX_ROWS;
    const rows = truncated ? rawRows.slice(0, EXPORT_MAX_ROWS) : rawRows;

    return c.json({
      transactions: rows.map(toPublicSafeTransactionResponse),
      truncated,
      maxExportRows: EXPORT_MAX_ROWS,
      pagination: {
        page: 1,
        pageSize: rows.length || pageSize,
        total: rows.length,
        totalPages: 1,
      },
    });
  }

  const [countRow] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(transactions)
    .where(whereClause);

  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = await db
    .select()
    .from(transactions)
    .where(whereClause)
    .orderBy(desc(transactions.id))
    .limit(pageSize)
    .offset(offset);

  return c.json({
    transactions: rows.map(toPublicSafeTransactionResponse),
    pagination: {
      page: safePage,
      pageSize,
      total,
      totalPages,
    },
  });
});

transactionRoutes.get('/:id', zValidate('param', positiveIntIdParamSchema), async (c) => {
  const { id } = c.req.valid('param');
  const db = c.get('db');

  const [tx] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
    .limit(1);
  if (!tx) return c.json({ error: 'Transaksi tidak ditemukan' }, 404);

  const muzakkis = await db
    .select()
    .from(transactionMuzakkis)
    .where(eq(transactionMuzakkis.transactionId, id));

  return c.json({ transaction: toPublicSafeTransactionResponse(tx), muzakkis });
});

transactionRoutes.post('/', zValidate('json', transactionInputSchema), async (c) => {
  const data = c.req.valid('json');
  const user = c.get('user');
  const db = c.get('db');

  const rawHeaderKey = c.req.header('Idempotency-Key')?.trim();
  const idempotencyKey = data.idempotencyKey || rawHeaderKey || undefined;
  if (idempotencyKey && (idempotencyKey.length < 8 || idempotencyKey.length > 128)) {
    return c.json({ error: 'Idempotency-Key harus 8 sampai 128 karakter.' }, 400);
  }

  // Cek idempotency per pemilik (officerId) dan hanya transaksi aktif (deleted_at IS NULL)
  // sebelum menaikkan receipt_counters agar retry tidak membakar nomor kwitansi.
  if (idempotencyKey) {
    const existing = await findByIdempotencyKey(db, user.id, idempotencyKey);
    if (existing) {
      return c.json({ ...existing, duplicate: true }, 200);
    }
  }

  const [setting] = await db
    .select()
    .from(zakatSettings)
    .orderBy(desc(zakatSettings.id))
    .limit(1);

  if (!setting) {
    return c.json({ error: 'Pengaturan zakat belum dibuat oleh Administrator.' }, 400);
  }

  // Cegah penyimpanan jika tarif/periode berubah saat petugas sedang mengisi form.
  if (
    (data.hijriYear && normalizeHijriYear(data.hijriYear) !== normalizeHijriYear(setting.hijriYear)) ||
    (data.expectedMoneyPerMuzakki !== undefined &&
      data.expectedMoneyPerMuzakki !== setting.moneyPerMuzakki) ||
    (data.expectedRicePerMuzakki !== undefined &&
      data.expectedRicePerMuzakki !== setting.ricePerMuzakki)
  ) {
    return c.json(
      { error: 'Pengaturan zakat baru saja diperbarui, silakan periksa kembali nominal.' },
      409
    );
  }

  const muzakkiCount = data.muzakkiNames.length;
  const calc = calculateTransaction({
    zakatType: data.zakatType,
    muzakkiCount,
    moneyPerMuzakki: setting.moneyPerMuzakki,
    ricePerMuzakki: setting.ricePerMuzakki,
    zakatMoneyAmount: data.zakatMoneyAmount,
    infaqAmount: data.infaqAmount,
    amountPaid: data.amountPaid,
  });

  if (!calc.ok) {
    return c.json({ error: calc.error || 'Perhitungan transaksi tidak valid.' }, 400);
  }

  // Alokasi nomor kwitansi, insert transaksi, dan insert muzakki dalam SATU db.batch
  // sehingga kegagalan insert atau bentrok idempotency_key membatalkan kenaikan counter (tanpa gap).
  const prefix = getReceiptPrefix(setting.hijriYear);
  const receiptNumberSql = sql<string>`${prefix} || printf('%04d', (SELECT last_seq FROM receipt_counters WHERE prefix = ${prefix}))`;

  const incrementCounterStmt = db
    .insert(receiptCounters)
    .values({ prefix, lastSeq: 1 })
    .onConflictDoUpdate({
      target: receiptCounters.prefix,
      set: { lastSeq: sql`${receiptCounters.lastSeq} + 1` },
    });

  const insertTxStmt = db
    .insert(transactions)
    .values({
      receiptNumber: receiptNumberSql,
      hijriYear: setting.hijriYear,
      zakatType: data.zakatType,
      muzakkiCount,
      zakatMoneyAmount: calc.zakatMoneyAmount,
      zakatRiceAmount: calc.zakatRiceAmount,
      infaqAmount: data.infaqAmount,
      totalMoneyDue: calc.totalMoneyDue,
      amountPaid: calc.amountPaid,
      changeAmount: calc.changeAmount,
      officerId: user.id,
      officerName: user.fullName,
      idempotencyKey: idempotencyKey ?? null,
    })
    .returning();

  const insertMuzakkisStmt = db
    .insert(transactionMuzakkis)
    .values(
      data.muzakkiNames.map((name) => ({
        transactionId: sql<number>`(SELECT id FROM transactions WHERE receipt_number = ${receiptNumberSql})`,
        name,
      }))
    )
    .returning();

  try {
    const [, createdRows, muzakkiRows] = await db.batch([
      incrementCounterStmt,
      insertTxStmt,
      insertMuzakkisStmt,
    ]);
    const createdTx = createdRows[0];
    return c.json(
      {
        transaction: createdTx ? toPublicSafeTransactionResponse(createdTx) : createdTx,
        muzakkis: muzakkiRows,
      },
      201
    );
  } catch (err) {
    if (idempotencyKey && isUniqueConstraintError(err)) {
      const existing = await findByIdempotencyKey(db, user.id, idempotencyKey);
      if (existing) {
        return c.json({ ...existing, duplicate: true }, 200);
      }
      return c.json(
        { error: 'Terjadi bentrok permintaan duplikat. Silakan coba lagi.' },
        409
      );
    }
    throw err;
  }
});

transactionRoutes.put(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  zValidate('json', transactionInputSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const data = c.req.valid('json');
    const currentUser = c.get('user');
    const db = c.get('db');

    const [existing] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
      .limit(1);
    if (!existing) return c.json({ error: 'Transaksi tidak ditemukan' }, 404);

    const existingMuzakkis = await db
      .select({ name: transactionMuzakkis.name })
      .from(transactionMuzakkis)
      .where(eq(transactionMuzakkis.transactionId, id));

    // Gunakan tarif sesuai tahun hijriah transaksi yang diedit (prospektif, tidak mengubah tarif historis).
    const [yearSetting] = await db
      .select()
      .from(zakatSettings)
      .where(eq(zakatSettings.hijriYear, existing.hijriYear))
      .limit(1);

    const safeCount = Math.max(1, existing.muzakkiCount);
    const moneyPerMuzakki =
      yearSetting?.moneyPerMuzakki ??
      (existing.zakatType === 'uang'
        ? Math.round(existing.zakatMoneyAmount / safeCount)
        : DEFAULT_MONEY_PER_MUZAKKI);
    const ricePerMuzakki =
      yearSetting?.ricePerMuzakki ??
      (existing.zakatType === 'beras'
        ? Number((existing.zakatRiceAmount / safeCount).toFixed(2))
        : DEFAULT_RICE_PER_MUZAKKI);

    const muzakkiCount = data.muzakkiNames.length;
    const calc = calculateTransaction({
      zakatType: data.zakatType,
      muzakkiCount,
      moneyPerMuzakki,
      ricePerMuzakki,
      zakatMoneyAmount: data.zakatMoneyAmount,
      infaqAmount: data.infaqAmount,
      amountPaid: data.amountPaid,
    });

    if (!calc.ok) {
      return c.json({ error: calc.error || 'Perhitungan transaksi tidak valid.' }, 400);
    }

    const beforeSnapshot = buildTransactionSnapshot(
      existing,
      existingMuzakkis.map((m) => m.name)
    );

    const afterSnapshot = buildTransactionSnapshot(
      {
        zakatType: data.zakatType,
        muzakkiCount,
        zakatMoneyAmount: calc.zakatMoneyAmount,
        zakatRiceAmount: calc.zakatRiceAmount,
        infaqAmount: data.infaqAmount,
        totalMoneyDue: calc.totalMoneyDue,
        amountPaid: calc.amountPaid,
        changeAmount: calc.changeAmount,
      },
      data.muzakkiNames
    );

    const updateTxStmt = db
      .update(transactions)
      .set({
        zakatType: data.zakatType,
        muzakkiCount,
        zakatMoneyAmount: calc.zakatMoneyAmount,
        zakatRiceAmount: calc.zakatRiceAmount,
        infaqAmount: data.infaqAmount,
        totalMoneyDue: calc.totalMoneyDue,
        amountPaid: calc.amountPaid,
        changeAmount: calc.changeAmount,
      })
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
      .returning();

    const deleteMuzakkisStmt = db
      .delete(transactionMuzakkis)
      .where(eq(transactionMuzakkis.transactionId, id));

    const insertMuzakkisStmt = db
      .insert(transactionMuzakkis)
      .values(data.muzakkiNames.map((name) => ({ transactionId: id, name })))
      .returning();

    const insertAuditStmt = db.insert(transactionAudits).values({
      transactionId: id,
      receiptNumber: existing.receiptNumber,
      action: 'update',
      changedBy: currentUser.id,
      changedByName: currentUser.fullName,
      beforeJson: JSON.stringify(beforeSnapshot),
      afterJson: JSON.stringify(afterSnapshot),
    });

    const [updatedRows, , muzakkiRows] = await db.batch([
      updateTxStmt,
      deleteMuzakkisStmt,
      insertMuzakkisStmt,
      insertAuditStmt,
    ]);

    const updatedTx = updatedRows[0];
    return c.json({
      transaction: updatedTx ? toPublicSafeTransactionResponse(updatedTx) : updatedTx,
      muzakkis: muzakkiRows,
    });
  }
);

transactionRoutes.delete(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const currentUser = c.get('user');
    const db = c.get('db');

    const [existing] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
      .limit(1);
    if (!existing) return c.json({ error: 'Transaksi tidak ditemukan' }, 404);

    const existingMuzakkis = await db
      .select({ name: transactionMuzakkis.name })
      .from(transactionMuzakkis)
      .where(eq(transactionMuzakkis.transactionId, id));

    const beforeSnapshot = buildTransactionSnapshot(
      existing,
      existingMuzakkis.map((m) => m.name)
    );

    // Soft delete dan simpan snapshot audit secara atomik agar jejak keuangan tetap utuh.
    const softDeleteStmt = db
      .update(transactions)
      .set({
        deletedAt: sql`(datetime('now'))`,
        deletedBy: currentUser.id,
      })
      .where(and(eq(transactions.id, id), isNull(transactions.deletedAt)))
      .returning({ id: transactions.id });

    const insertAuditStmt = db.insert(transactionAudits).values({
      transactionId: id,
      receiptNumber: existing.receiptNumber,
      action: 'delete',
      changedBy: currentUser.id,
      changedByName: currentUser.fullName,
      beforeJson: JSON.stringify(beforeSnapshot),
      afterJson: null,
    });

    const [deletedRows] = await db.batch([softDeleteStmt, insertAuditStmt]);
    if (!deletedRows[0]) return c.json({ error: 'Transaksi tidak ditemukan' }, 404);
    return c.json({ success: true });
  }
);
