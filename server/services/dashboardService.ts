import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { zakatSettings, transactions } from '../../src/db/schema';
import { DEFAULT_HIJRI_YEAR } from '../../shared/constants';
import { maskReceiptNumber } from '../../shared/schemas';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface DashboardSummary {
  uangTotal: number;
  uangMuzakki: number;
  berasTotal: number;
  berasMuzakki: number;
  malTotal: number;
  malMuzakki: number;
  infaqTotal: number;
  totalTransactions: number;
  totalMuzakki: number;
}

export interface ChartDayPoint {
  date: string;
  label: string;
  uang: number;
  mal: number;
  infaq: number;
  count: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PublicTransactionRow {
  rowKey: string;
  receiptNumber: string;
  hijriYear: string;
  zakatType: 'uang' | 'beras' | 'mal';
  muzakkiCount: number;
  zakatMoneyAmount: number;
  zakatRiceAmount: number;
  infaqAmount: number;
  createdDate: string;
}

function getWibDateString(timestampMs: number): string {
  const wib = new Date(timestampMs + WIB_OFFSET_MS);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function buildLast7WibDays(nowMs: number): ChartDayPoint[] {
  const formatter = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  });
  const days: ChartDayPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const pointMs = nowMs - i * DAY_MS;
    const isoDate = getWibDateString(pointMs);
    const label = formatter.format(new Date(pointMs));
    days.push({ date: isoDate, label, uang: 0, mal: 0, infaq: 0, count: 0 });
  }
  return days;
}

export async function resolveHijriYear(
  db: DrizzleD1Database,
  requestedYear?: string
): Promise<string> {
  if (requestedYear) return requestedYear;
  const [setting] = await db
    .select({ hijriYear: zakatSettings.hijriYear })
    .from(zakatSettings)
    .orderBy(desc(zakatSettings.id))
    .limit(1);
  return setting?.hijriYear || DEFAULT_HIJRI_YEAR;
}

export async function resolvePublicHijriYear(
  db: DrizzleD1Database,
  requestedYear?: string
): Promise<string | null> {
  if (requestedYear) {
    const [found] = await db
      .select({ hijriYear: zakatSettings.hijriYear })
      .from(zakatSettings)
      .where(eq(zakatSettings.hijriYear, requestedYear))
      .limit(1);
    return found ? found.hijriYear : null;
  }
  const [latest] = await db
    .select({ hijriYear: zakatSettings.hijriYear })
    .from(zakatSettings)
    .orderBy(desc(zakatSettings.id))
    .limit(1);
  return latest?.hijriYear || DEFAULT_HIJRI_YEAR;
}

export async function getDashboardSummary(
  db: DrizzleD1Database,
  hijriYear: string
): Promise<DashboardSummary> {
  const [row] = await db
    .select({
      totalTransactions: sql<number>`COUNT(*)`,
      totalMuzakki: sql<number>`COALESCE(SUM(${transactions.muzakkiCount}), 0)`,
      uangTotal: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'uang' THEN ${transactions.zakatMoneyAmount} ELSE 0 END), 0)`,
      uangMuzakki: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'uang' THEN ${transactions.muzakkiCount} ELSE 0 END), 0)`,
      berasTotal: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'beras' THEN ${transactions.zakatRiceAmount} ELSE 0 END), 0)`,
      berasMuzakki: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'beras' THEN ${transactions.muzakkiCount} ELSE 0 END), 0)`,
      malTotal: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'mal' THEN ${transactions.zakatMoneyAmount} ELSE 0 END), 0)`,
      malMuzakki: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'mal' THEN ${transactions.muzakkiCount} ELSE 0 END), 0)`,
      infaqTotal: sql<number>`COALESCE(SUM(${transactions.infaqAmount}), 0)`,
    })
    .from(transactions)
    .where(and(eq(transactions.hijriYear, hijriYear), isNull(transactions.deletedAt)));

  return {
    uangTotal: Number(row?.uangTotal ?? 0),
    uangMuzakki: Number(row?.uangMuzakki ?? 0),
    berasTotal: Number(Number(row?.berasTotal ?? 0).toFixed(2)),
    berasMuzakki: Number(row?.berasMuzakki ?? 0),
    malTotal: Number(row?.malTotal ?? 0),
    malMuzakki: Number(row?.malMuzakki ?? 0),
    infaqTotal: Number(row?.infaqTotal ?? 0),
    totalTransactions: Number(row?.totalTransactions ?? 0),
    totalMuzakki: Number(row?.totalMuzakki ?? 0),
  };
}

export async function getDashboardChart7Days(
  db: DrizzleD1Database,
  hijriYear: string
): Promise<ChartDayPoint[]> {
  const days = buildLast7WibDays(Date.now());
  const earliestWibDate = days[0].date;
  // Konversi batas awal 00:00 WIB menjadi UTC ("YYYY-MM-DD HH:MM:SS") agar indeks (hijri_year, created_at) tetap terpakai.
  const earliestUtc = new Date(`${earliestWibDate}T00:00:00+07:00`)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');

  const dayExpr = sql<string>`date(${transactions.createdAt}, '+7 hours')`;

  const rows = await db
    .select({
      day: dayExpr,
      uang: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'uang' THEN ${transactions.zakatMoneyAmount} ELSE 0 END), 0)`,
      mal: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} = 'mal' THEN ${transactions.zakatMoneyAmount} ELSE 0 END), 0)`,
      infaq: sql<number>`COALESCE(SUM(${transactions.infaqAmount}), 0)`,
      count: sql<number>`COUNT(*)`,
    })
    .from(transactions)
    .where(
      and(
        eq(transactions.hijriYear, hijriYear),
        isNull(transactions.deletedAt),
        gte(transactions.createdAt, earliestUtc)
      )
    )
    .groupBy(dayExpr);

  const byDay = new Map(rows.map((r) => [r.day, r]));
  for (const bucket of days) {
    const match = byDay.get(bucket.date);
    if (match) {
      bucket.uang = Number(match.uang ?? 0);
      bucket.mal = Number(match.mal ?? 0);
      bucket.infaq = Number(match.infaq ?? 0);
      bucket.count = Number(match.count ?? 0);
    }
  }
  return days;
}

function getPreviousHijriYear(hijriYear: string): string | null {
  const match = /^(\d{4})\s*H$/i.exec(hijriYear.trim());
  if (!match) return null;
  const prev = Number(match[1]) - 1;
  return prev > 0 ? `${prev} H` : null;
}

async function getTotalMoneyByYear(
  db: DrizzleD1Database,
  hijriYear: string
): Promise<number> {
  const [row] = await db
    .select({
      total: sql<number>`COALESCE(SUM(CASE WHEN ${transactions.zakatType} IN ('uang', 'mal') THEN ${transactions.zakatMoneyAmount} ELSE 0 END) + SUM(${transactions.infaqAmount}), 0)`,
    })
    .from(transactions)
    .where(and(eq(transactions.hijriYear, hijriYear), isNull(transactions.deletedAt)));

  return Number(row?.total ?? 0);
}

export async function getDashboardData(
  db: DrizzleD1Database,
  options: {
    requestedYear?: string;
    page: number;
    pageSize: number;
    publicView: boolean;
  }
) {
  const activeHijriYear = await resolveHijriYear(db, options.requestedYear);
  const previousHijriYear = getPreviousHijriYear(activeHijriYear);
  const [summary, chart7Days, previousTotalMoney] = await Promise.all([
    getDashboardSummary(db, activeHijriYear),
    getDashboardChart7Days(db, activeHijriYear),
    previousHijriYear ? getTotalMoneyByYear(db, previousHijriYear) : Promise.resolve(0),
  ]);

  const currentTotalMoney = summary.uangTotal + summary.malTotal + summary.infaqTotal;
  const diffAmount = currentTotalMoney - previousTotalMoney;
  const diffPercent =
    previousTotalMoney > 0
      ? Number(((diffAmount / previousTotalMoney) * 100).toFixed(1))
      : null;

  const comparison = previousHijriYear
    ? {
        previousHijriYear,
        previousTotalMoney,
        diffAmount,
        diffPercent,
      }
    : undefined;

  const total = summary.totalTransactions;
  const totalPages = Math.max(1, Math.ceil(total / options.pageSize));
  const safePage = Math.min(options.page, totalPages);
  const offset = (safePage - 1) * options.pageSize;

  const whereClause = and(
    eq(transactions.hijriYear, activeHijriYear),
    isNull(transactions.deletedAt)
  );

  const recentTransactions = options.publicView
    ? (
        await db
          .select({
            receiptNumber: transactions.receiptNumber,
            hijriYear: transactions.hijriYear,
            zakatType: transactions.zakatType,
            muzakkiCount: transactions.muzakkiCount,
            zakatMoneyAmount: transactions.zakatMoneyAmount,
            zakatRiceAmount: transactions.zakatRiceAmount,
            infaqAmount: transactions.infaqAmount,
            createdDate: sql<string>`date(${transactions.createdAt}, '+7 hours')`,
          })
          .from(transactions)
          .where(whereClause)
          .orderBy(desc(transactions.createdAt), desc(transactions.id))
          .limit(options.pageSize)
          .offset(offset)
      ).map(
        (tx, index): PublicTransactionRow => ({
          rowKey: `${safePage}-${index}`,
          // Sensor angka urutan belakang nomor kwitansi di endpoint publik agar urutan internal tidak terekspos.
          receiptNumber: maskReceiptNumber(tx.receiptNumber),
          hijriYear: tx.hijriYear,
          zakatType: tx.zakatType,
          muzakkiCount: tx.muzakkiCount,
          zakatMoneyAmount: tx.zakatMoneyAmount,
          zakatRiceAmount: tx.zakatRiceAmount,
          infaqAmount: tx.infaqAmount,
          createdDate: tx.createdDate,
        })
      )
    : await db
        .select()
        .from(transactions)
        .where(whereClause)
        .orderBy(desc(transactions.createdAt), desc(transactions.id))
        .limit(options.pageSize)
        .offset(offset);

  return {
    activeHijriYear,
    summary: {
      uangTotal: summary.uangTotal,
      uangMuzakki: summary.uangMuzakki,
      berasTotal: summary.berasTotal,
      berasMuzakki: summary.berasMuzakki,
      malTotal: summary.malTotal,
      malMuzakki: summary.malMuzakki,
      infaqTotal: summary.infaqTotal,
    },
    comparison,
    chart7Days,
    recentTransactions,
    pagination: {
      page: safePage,
      pageSize: options.pageSize,
      total,
      totalPages,
    } satisfies PaginationMeta,
  };
}
