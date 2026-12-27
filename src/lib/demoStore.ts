import type {
  AuthUser,
  DashboardData,
  PaginationMeta,
  PublicDashboardData,
  PublicTransactionRow,
  Transaction,
  TransactionMuzakki,
  ZakatSetting,
  ZakatType,
} from './api';
import { calculateTransaction } from '@shared/calculate';
import {
  DEFAULT_HIJRI_YEAR,
  DEFAULT_MONEY_PER_MUZAKKI,
  DEFAULT_RICE_PER_MUZAKKI,
} from '@shared/constants';
import { formatReceiptNumber, maskReceiptNumber, normalizeHijriYear } from '@shared/schemas';

const today = new Date();
const daysAgo = (n: number) => {
  const d = new Date(today.getTime() - n * 24 * 60 * 60 * 1000);
  return d.toISOString();
};

const initialSettings: ZakatSetting[] = [
  {
    id: 1,
    hijriYear: '1447 H',
    moneyPerMuzakki: 50000,
    ricePerMuzakki: 3.5,
    updatedAt: daysAgo(5),
  },
];

interface DemoTxRecord {
  transaction: Transaction;
  muzakkis: TransactionMuzakki[];
}

const initialTransactions: DemoTxRecord[] = [
  {
    transaction: {
      id: 1,
      receiptNumber: 'ZKT-1447-0001',
      hijriYear: '1447 H',
      zakatType: 'uang',
      muzakkiCount: 3,
      zakatMoneyAmount: 150000,
      zakatRiceAmount: 0,
      infaqAmount: 50000,
      totalMoneyDue: 200000,
      amountPaid: 200000,
      changeAmount: 0,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(4),
    },
    muzakkis: [
      { id: 1, transactionId: 1, name: 'AHMAD FAUZAN' },
      { id: 2, transactionId: 1, name: 'SITI AMINAH' },
      { id: 3, transactionId: 1, name: 'MUHAMMAD RIZKY' },
    ],
  },
  {
    transaction: {
      id: 2,
      receiptNumber: 'ZKT-1447-0002',
      hijriYear: '1447 H',
      zakatType: 'uang',
      muzakkiCount: 2,
      zakatMoneyAmount: 100000,
      zakatRiceAmount: 0,
      infaqAmount: 25000,
      totalMoneyDue: 125000,
      amountPaid: 150000,
      changeAmount: 25000,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(3),
    },
    muzakkis: [
      { id: 4, transactionId: 2, name: 'BUDI SANTOSO' },
      { id: 5, transactionId: 2, name: 'RATNA DEWI' },
    ],
  },
  {
    transaction: {
      id: 3,
      receiptNumber: 'ZKT-1447-0003',
      hijriYear: '1447 H',
      zakatType: 'beras',
      muzakkiCount: 4,
      zakatMoneyAmount: 0,
      zakatRiceAmount: 14,
      infaqAmount: 30000,
      totalMoneyDue: 30000,
      amountPaid: 50000,
      changeAmount: 20000,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(2),
    },
    muzakkis: [
      { id: 6, transactionId: 3, name: 'HENDRA WIJAYA' },
      { id: 7, transactionId: 3, name: 'NURUL HIDAYAH' },
      { id: 8, transactionId: 3, name: 'FARHAN ALFARIZI' },
      { id: 9, transactionId: 3, name: 'AISYAH PUTRI' },
    ],
  },
  {
    transaction: {
      id: 4,
      receiptNumber: 'ZKT-1447-0004',
      hijriYear: '1447 H',
      zakatType: 'beras',
      muzakkiCount: 2,
      zakatMoneyAmount: 0,
      zakatRiceAmount: 7,
      infaqAmount: 0,
      totalMoneyDue: 0,
      amountPaid: 0,
      changeAmount: 0,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(1),
    },
    muzakkis: [
      { id: 10, transactionId: 4, name: 'AGUS SETIAWAN' },
      { id: 11, transactionId: 4, name: 'LESTARI NINGSIH' },
    ],
  },
  {
    transaction: {
      id: 5,
      receiptNumber: 'ZKT-1447-0005',
      hijriYear: '1447 H',
      zakatType: 'mal',
      muzakkiCount: 1,
      zakatMoneyAmount: 2500000,
      zakatRiceAmount: 0,
      infaqAmount: 100000,
      totalMoneyDue: 2600000,
      amountPaid: 2600000,
      changeAmount: 0,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(1),
    },
    muzakkis: [
      { id: 12, transactionId: 5, name: 'H. ABDURRAHMAN' },
    ],
  },
  {
    transaction: {
      id: 6,
      receiptNumber: 'ZKT-1447-0006',
      hijriYear: '1447 H',
      zakatType: 'mal',
      muzakkiCount: 1,
      zakatMoneyAmount: 1200000,
      zakatRiceAmount: 0,
      infaqAmount: 50000,
      totalMoneyDue: 1250000,
      amountPaid: 1300000,
      changeAmount: 50000,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(0),
    },
    muzakkis: [
      { id: 13, transactionId: 6, name: 'HJ. KHADIJAH' },
    ],
  },
];

const extraDemoNames = [
  'TAUFIQ HIDAYAT',
  'DEWI LESTARI',
  'RIZAL RAMADHAN',
  'NURJANAH',
  'IRWAN SYAHPUTRA',
  'MAYA SARI',
  'DEDI KURNIAWAN',
  'FITRI HANDAYANI',
  'YUSUF PRATAMA',
  'ANDI WIJAYA',
  'KARTIKA SARI',
  'FADLI RAHMAN',
  'SARI PUSPITA',
  'EKO PRASETYO',
];

for (let i = 0; i < 14; i++) {
  const id = 7 + i;
  const types: ZakatType[] = ['uang', 'beras', 'mal'];
  const zakatType = types[i % 3];
  const muzakkiCount = zakatType === 'mal' ? 1 : (i % 3) + 1;
  const zakatMoneyAmount =
    zakatType === 'uang' ? muzakkiCount * 50000 : zakatType === 'mal' ? 1000000 + (i % 4) * 250000 : 0;
  const zakatRiceAmount = zakatType === 'beras' ? muzakkiCount * 3.5 : 0;
  const infaqAmount = (i % 4) * 25000;
  const totalMoneyDue = zakatMoneyAmount + infaqAmount;

  initialTransactions.push({
    transaction: {
      id,
      receiptNumber: `ZKT-1447-${String(id).padStart(4, '0')}`,
      hijriYear: '1447 H',
      zakatType,
      muzakkiCount,
      zakatMoneyAmount,
      zakatRiceAmount,
      infaqAmount,
      totalMoneyDue,
      amountPaid: totalMoneyDue,
      changeAmount: 0,
      officerId: 1,
      officerName: 'Akun Demo',
      createdAt: daysAgo(i % 6),
    },
    muzakkis: Array.from({ length: muzakkiCount }, (_, mIdx) => ({
      id: 100 + i * 5 + mIdx,
      transactionId: id,
      name: mIdx === 0 ? extraDemoNames[i] : `${extraDemoNames[i]} (${mIdx + 1})`,
    })),
  });
}

for (const pastYear of ['1446 H', '1445 H']) {
  for (let i = 0; i < 20; i++) {
    const id = initialTransactions.length + 1;
    const types: ZakatType[] = ['uang', 'beras', 'mal'];
    const zakatType = types[(i + (pastYear === '1445 H' ? 1 : 0)) % 3];
    const muzakkiCount = zakatType === 'mal' ? 1 : (i % 4) + 1;
    const moneyRate = pastYear === '1446 H' ? 45000 : 50000;
    const zakatMoneyAmount =
      zakatType === 'uang'
        ? muzakkiCount * moneyRate
        : zakatType === 'mal'
        ? 1000000 + (i % 5) * 250000
        : 0;
    const zakatRiceAmount = zakatType === 'beras' ? muzakkiCount * 3.5 : 0;
    const infaqAmount = (i % 4) * 25000;
    const totalMoneyDue = zakatMoneyAmount + infaqAmount;
    const yearNum = pastYear.replace(/\D/g, '');

    initialTransactions.push({
      transaction: {
        id,
        receiptNumber: `ZKT-${yearNum}-${String(i + 1).padStart(4, '0')}`,
        hijriYear: pastYear,
        zakatType,
        muzakkiCount,
        zakatMoneyAmount,
        zakatRiceAmount,
        infaqAmount,
        totalMoneyDue,
        amountPaid: totalMoneyDue,
        changeAmount: 0,
        officerId: 1,
        officerName: 'Akun Demo',
        createdAt: daysAgo((pastYear === '1446 H' ? 350 : 700) + (i % 10)),
      },
      muzakkis: Array.from({ length: muzakkiCount }, (_, mIdx) => ({
        id: 200 + id * 5 + mIdx,
        transactionId: id,
        name:
          mIdx === 0
            ? extraDemoNames[i % extraDemoNames.length]
            : `${extraDemoNames[i % extraDemoNames.length]} (${mIdx + 1})`,
      })),
    });
  }
}

for (let i = 1; i < 20; i++) {
  initialSettings.push({
    id: i + 1,
    hijriYear: `${1447 - i} H`,
    moneyPerMuzakki: 45000 + (i % 3) * 5000,
    ricePerMuzakki: 3.5,
    updatedAt: daysAgo(30 * i),
  });
}

const initialUsers: AuthUser[] = [
  {
    id: 1,
    username: 'demo',
    fullName: 'Akun Demo',
    role: 'demo',
    createdAt: daysAgo(10),
  },
  {
    id: 2,
    username: 'petugas_demo',
    fullName: 'Petugas Demo',
    role: 'petugas',
    createdAt: daysAgo(5),
  },
  ...Array.from({ length: 18 }, (_, i) => ({
    id: 3 + i,
    username: `petugas_${i + 1}`,
    fullName: extraDemoNames[i % extraDemoNames.length],
    role: 'petugas' as const,
    createdAt: daysAgo(i + 1),
  })),
];

let demoSettings: ZakatSetting[] = structuredClone(initialSettings);
let demoTransactions: DemoTxRecord[] = structuredClone(initialTransactions);
let demoUsers: AuthUser[] = structuredClone(initialUsers);
const demoIdempotencyMap = new Map<string, number>();
let nextTxId = 61;
let nextMuzakkiId = 600;
let nextSettingId = 21;
let nextUserId = 21;

export function resetDemoStore() {
  demoSettings = structuredClone(initialSettings);
  demoTransactions = structuredClone(initialTransactions);
  demoUsers = structuredClone(initialUsers);
  demoIdempotencyMap.clear();
  nextTxId = initialTransactions.length + 1;
  nextMuzakkiId = 600;
  nextSettingId = initialSettings.length + 1;
  nextUserId = initialUsers.length + 1;
}

function getDemoDashboard(params: {
  hijriYear?: string;
  page?: number;
  pageSize?: number;
  publicView: true;
}): PublicDashboardData;
function getDemoDashboard(params?: {
  hijriYear?: string;
  page?: number;
  pageSize?: number;
  publicView?: false;
}): DashboardData;
function getDemoDashboard(params?: {
  hijriYear?: string;
  page?: number;
  pageSize?: number;
  publicView?: boolean;
}): DashboardData | PublicDashboardData {
    const activeHijriYear = demoSettings[0]?.hijriYear ?? DEFAULT_HIJRI_YEAR;
    const targetYear = params?.hijriYear || activeHijriYear;
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const yearTxs = demoTransactions.filter((r) => r.transaction.hijriYear === targetYear);

    const summary: DashboardData['summary'] = {
      uangTotal: 0,
      uangMuzakki: 0,
      berasTotal: 0,
      berasMuzakki: 0,
      malTotal: 0,
      malMuzakki: 0,
      infaqTotal: 0,
    };

    const dailyMap = new Map<string, { uang: number; mal: number; infaq: number; count: number }>();
    const wibFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
    for (const { transaction: tx } of yearTxs) {
      const dateKey = wibFormatter.format(new Date(tx.createdAt));
      const day = dailyMap.get(dateKey) ?? { uang: 0, mal: 0, infaq: 0, count: 0 };
      if (tx.zakatType === 'uang') {
        summary.uangTotal += tx.zakatMoneyAmount;
        summary.uangMuzakki += tx.muzakkiCount;
        day.uang += tx.zakatMoneyAmount;
      } else if (tx.zakatType === 'beras') {
        summary.berasTotal += tx.zakatRiceAmount;
        summary.berasMuzakki += tx.muzakkiCount;
      } else if (tx.zakatType === 'mal') {
        summary.malTotal += tx.zakatMoneyAmount;
        summary.malMuzakki += tx.muzakkiCount;
        day.mal += tx.zakatMoneyAmount;
      }
      summary.infaqTotal += tx.infaqAmount;
      day.infaq += tx.infaqAmount;
      day.count += 1;
      dailyMap.set(dateKey, day);
    }

    const chart7Days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(Date.now() - (6 - idx) * 24 * 60 * 60 * 1000);
      const date = wibFormatter.format(d);
      const bucket = dailyMap.get(date) ?? { uang: 0, mal: 0, infaq: 0, count: 0 };
      return {
        date,
        label: d.toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          timeZone: 'Asia/Jakarta',
        }),
        ...bucket,
      };
    });

    const sortedYearTxs = [...yearTxs].sort(
      (a, b) =>
        new Date(b.transaction.createdAt).getTime() - new Date(a.transaction.createdAt).getTime() ||
        b.transaction.id - a.transaction.id
    );
    const total = sortedYearTxs.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    const sliced = sortedYearTxs.slice(offset, offset + pageSize);

    const yearMatch = /^(\d{4})\s*H$/i.exec(targetYear.trim());
    const previousHijriYear =
      yearMatch && Number(yearMatch[1]) > 1 ? `${Number(yearMatch[1]) - 1} H` : null;
    const previousTotalMoney = previousHijriYear
      ? demoTransactions
          .filter((r) => r.transaction.hijriYear === previousHijriYear)
          .reduce(
            (acc, r) =>
              acc +
              (r.transaction.zakatType === 'uang' || r.transaction.zakatType === 'mal'
                ? r.transaction.zakatMoneyAmount
                : 0) +
              r.transaction.infaqAmount,
            0
          )
      : 0;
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

    if (params?.publicView) {
      const publicTransactions: PublicTransactionRow[] = sliced.map((r, index) => ({
        rowKey: `${safePage}-${index}`,
        receiptNumber: maskReceiptNumber(r.transaction.receiptNumber),
        hijriYear: r.transaction.hijriYear,
        zakatType: r.transaction.zakatType,
        muzakkiCount: r.transaction.muzakkiCount,
        zakatMoneyAmount: r.transaction.zakatMoneyAmount,
        zakatRiceAmount: r.transaction.zakatRiceAmount,
        infaqAmount: r.transaction.infaqAmount,
        createdDate: wibFormatter.format(new Date(r.transaction.createdAt)),
      }));

      return {
        activeHijriYear: targetYear,
        summary,
        comparison,
        chart7Days,
        recentTransactions: publicTransactions,
        pagination: {
          page: safePage,
          pageSize,
          total,
          totalPages,
        },
      };
    }

    const recentTransactions = sliced.map((r) => ({ ...r.transaction }));

    return {
      activeHijriYear: targetYear,
      summary,
      comparison,
      chart7Days,
      recentTransactions,
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
    };
}

export const demoStore = {
  getSettings(): { setting: ZakatSetting | null; history: ZakatSetting[] } {
    return {
      setting: demoSettings[0] ?? null,
      history: [...demoSettings],
    };
  },

  updateSettings(body: { hijriYear: string; moneyPerMuzakki: number; ricePerMuzakki: number }): { setting: ZakatSetting } {
    const normalizedYear = normalizeHijriYear(body.hijriYear);
    if (demoSettings[0] && normalizeHijriYear(demoSettings[0].hijriYear) === normalizedYear) {
      demoSettings[0] = {
        ...demoSettings[0],
        hijriYear: normalizedYear,
        moneyPerMuzakki: body.moneyPerMuzakki,
        ricePerMuzakki: body.ricePerMuzakki,
        updatedAt: new Date().toISOString(),
      };
      return { setting: demoSettings[0] };
    }
    const newSetting: ZakatSetting = {
      id: nextSettingId++,
      hijriYear: normalizedYear,
      moneyPerMuzakki: body.moneyPerMuzakki,
      ricePerMuzakki: body.ricePerMuzakki,
      updatedAt: new Date().toISOString(),
    };
    demoSettings = [newSetting, ...demoSettings];
    return { setting: newSetting };
  },

  updateSettingById(id: number, body: { hijriYear: string; moneyPerMuzakki: number; ricePerMuzakki: number }): { setting: ZakatSetting } {
    const idx = demoSettings.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Pengaturan tidak ditemukan.');
    const normalizedYear = normalizeHijriYear(body.hijriYear);
    demoSettings[idx] = {
      ...demoSettings[idx],
      ...body,
      hijriYear: normalizedYear,
      updatedAt: new Date().toISOString(),
    };
    return { setting: demoSettings[idx] };
  },

  deleteSettingById(id: number): { success: boolean } {
    if (demoSettings[0]?.id === id) {
      throw new Error(
        'Pengaturan aktif tidak dapat dihapus. Tambahkan periode baru terlebih dahulu jika ingin mengganti periode aktif.'
      );
    }
    demoSettings = demoSettings.filter((s) => s.id !== id);
    return { success: true };
  },

  getDashboard: getDemoDashboard,

  getTransactions(params?: {
    search?: string;
    zakatType?: string;
    hijriYear?: string;
    page?: number;
    pageSize?: number;
    all?: boolean;
  }): {
    transactions: Transaction[];
    pagination: PaginationMeta;
    truncated?: boolean;
    maxExportRows?: number;
  } {
    let list = [...demoTransactions].sort(
      (a, b) =>
        new Date(b.transaction.createdAt).getTime() -
          new Date(a.transaction.createdAt).getTime() ||
        b.transaction.id - a.transaction.id
    );
    if (params?.hijriYear?.trim() && params.hijriYear !== 'all') {
      const y = normalizeHijriYear(params.hijriYear);
      list = list.filter((r) => normalizeHijriYear(r.transaction.hijriYear) === y);
    }
    if (params?.zakatType && params.zakatType !== 'all') {
      list = list.filter((r) => r.transaction.zakatType === params.zakatType);
    }
    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.transaction.receiptNumber.toLowerCase().includes(q) ||
          r.transaction.officerName.toLowerCase().includes(q) ||
          r.muzakkis.some((m) => m.name.toLowerCase().includes(q))
      );
    }
    if (params?.all) {
      const EXPORT_MAX_ROWS = 5000;
      const truncated = list.length > EXPORT_MAX_ROWS;
      const sliced = truncated ? list.slice(0, EXPORT_MAX_ROWS) : list;
      return {
        transactions: sliced.map((r) => ({ ...r.transaction })),
        truncated,
        maxExportRows: EXPORT_MAX_ROWS,
        pagination: {
          page: 1,
          pageSize: sliced.length || params.pageSize || 10,
          total: sliced.length,
          totalPages: 1,
        },
      };
    }
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 10;
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;

    return {
      transactions: list.slice(offset, offset + pageSize).map((r) => ({ ...r.transaction })),
      pagination: {
        page: safePage,
        pageSize,
        total,
        totalPages,
      },
    };
  },

  getTransactionById(id: number): { transaction: Transaction; muzakkis: TransactionMuzakki[] } {
    const found = demoTransactions.find((r) => r.transaction.id === id);
    if (!found) throw new Error('Transaksi tidak ditemukan.');
    return {
      transaction: found.transaction,
      muzakkis: found.muzakkis,
    };
  },

  createTransaction(body: {
    zakatType: ZakatType;
    muzakkiNames: string[];
    zakatMoneyAmount: number;
    zakatRiceAmount: number;
    infaqAmount: number;
    amountPaid: number;
    hijriYear?: string;
    expectedMoneyPerMuzakki?: number;
    expectedRicePerMuzakki?: number;
    idempotencyKey?: string;
  }, officerName: string): { transaction: Transaction; muzakkis: TransactionMuzakki[] } {
    if (body.idempotencyKey) {
      const existingId = demoIdempotencyMap.get(body.idempotencyKey);
      if (existingId !== undefined) {
        const existing = demoTransactions.find((r) => r.transaction.id === existingId);
        if (existing) {
          return { transaction: existing.transaction, muzakkis: existing.muzakkis };
        }
      }
    }
    const activeSetting = demoSettings[0];
    if (!activeSetting) {
      throw new Error('Pengaturan zakat belum dibuat oleh Administrator.');
    }
    const calc = calculateTransaction({
      zakatType: body.zakatType,
      muzakkiCount: body.muzakkiNames.length,
      moneyPerMuzakki: activeSetting.moneyPerMuzakki,
      ricePerMuzakki: activeSetting.ricePerMuzakki,
      zakatMoneyAmount: body.zakatMoneyAmount,
      infaqAmount: body.infaqAmount,
      amountPaid: body.amountPaid,
    });
    if (!calc.ok) {
      throw new Error(calc.error || 'Perhitungan transaksi tidak valid.');
    }

    const id = nextTxId++;
    const activeYear = activeSetting.hijriYear ?? DEFAULT_HIJRI_YEAR;
    const receiptNumber = formatReceiptNumber(activeYear, id);

    const transaction: Transaction = {
      id,
      receiptNumber,
      hijriYear: activeYear,
      zakatType: body.zakatType,
      muzakkiCount: body.muzakkiNames.length,
      zakatMoneyAmount: calc.zakatMoneyAmount,
      zakatRiceAmount: calc.zakatRiceAmount,
      infaqAmount: body.infaqAmount,
      totalMoneyDue: calc.totalMoneyDue,
      amountPaid: calc.amountPaid,
      changeAmount: calc.changeAmount,
      officerId: 1,
      officerName,
      createdAt: new Date().toISOString(),
    };

    const muzakkis: TransactionMuzakki[] = body.muzakkiNames.map((name) => ({
      id: nextMuzakkiId++,
      transactionId: id,
      name: name.toUpperCase(),
    }));

    demoTransactions.push({ transaction, muzakkis });
    if (body.idempotencyKey) {
      demoIdempotencyMap.set(body.idempotencyKey, transaction.id);
    }
    return { transaction, muzakkis };
  },

  updateTransaction(
    id: number,
    body: {
      zakatType: ZakatType;
      muzakkiNames: string[];
      zakatMoneyAmount: number;
      zakatRiceAmount: number;
      infaqAmount: number;
      amountPaid: number;
    }
  ): { transaction: Transaction; muzakkis: TransactionMuzakki[] } {
    const idx = demoTransactions.findIndex((r) => r.transaction.id === id);
    if (idx === -1) throw new Error('Transaksi tidak ditemukan.');
    const existing = demoTransactions[idx];
    const yearSetting = demoSettings.find(
      (s) => normalizeHijriYear(s.hijriYear) === normalizeHijriYear(existing.transaction.hijriYear)
    );
    const safeCount = Math.max(1, existing.transaction.muzakkiCount);
    const moneyPerMuzakki =
      yearSetting?.moneyPerMuzakki ??
      (existing.transaction.zakatType === 'uang'
        ? Math.round(existing.transaction.zakatMoneyAmount / safeCount)
        : DEFAULT_MONEY_PER_MUZAKKI);
    const ricePerMuzakki =
      yearSetting?.ricePerMuzakki ??
      (existing.transaction.zakatType === 'beras'
        ? Number((existing.transaction.zakatRiceAmount / safeCount).toFixed(2))
        : DEFAULT_RICE_PER_MUZAKKI);

    const calc = calculateTransaction({
      zakatType: body.zakatType,
      muzakkiCount: body.muzakkiNames.length,
      moneyPerMuzakki,
      ricePerMuzakki,
      zakatMoneyAmount: body.zakatMoneyAmount,
      infaqAmount: body.infaqAmount,
      amountPaid: body.amountPaid,
    });
    if (!calc.ok) {
      throw new Error(calc.error || 'Perhitungan transaksi tidak valid.');
    }

    const updatedTx: Transaction = {
      ...existing.transaction,
      zakatType: body.zakatType,
      muzakkiCount: body.muzakkiNames.length,
      zakatMoneyAmount: calc.zakatMoneyAmount,
      zakatRiceAmount: calc.zakatRiceAmount,
      infaqAmount: body.infaqAmount,
      totalMoneyDue: calc.totalMoneyDue,
      amountPaid: calc.amountPaid,
      changeAmount: calc.changeAmount,
    };

    const muzakkis: TransactionMuzakki[] = body.muzakkiNames.map((name) => ({
      id: nextMuzakkiId++,
      transactionId: id,
      name: name.toUpperCase(),
    }));

    demoTransactions[idx] = { transaction: updatedTx, muzakkis };
    return { transaction: updatedTx, muzakkis };
  },

  deleteTransaction(id: number): { success: boolean } {
    demoTransactions = demoTransactions.filter((r) => r.transaction.id !== id);
    return { success: true };
  },

  getUsers(): { users: AuthUser[] } {
    return { users: [...demoUsers] };
  },

  createUser(body: { username: string; password: string; fullName: string; role: AuthUser['role'] }): { user: AuthUser } {
    const newUser: AuthUser = {
      id: nextUserId++,
      username: body.username,
      fullName: body.fullName,
      role: body.role,
      createdAt: new Date().toISOString(),
    };
    demoUsers.push(newUser);
    return { user: newUser };
  },

  updateUser(
    id: number,
    body: { username: string; fullName: string; currentPassword?: string; password?: string }
  ): { user: AuthUser } {
    const idx = demoUsers.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('Pengguna tidak ditemukan.');
    if (body.password) {
      if (!body.currentPassword) {
        throw new Error('Konfirmasi password Anda wajib diisi untuk mengganti password.');
      }
      throw new Error(
        'Mode Demo tidak mendukung perubahan password karena simulasi berjalan lokal tanpa verifikasi hash server.'
      );
    }
    demoUsers[idx] = { ...demoUsers[idx], username: body.username, fullName: body.fullName };
    return { user: demoUsers[idx] };
  },

  updateUserRole(id: number, role: AuthUser['role']): { user: AuthUser } {
    const idx = demoUsers.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('Pengguna tidak ditemukan.');
    demoUsers[idx] = { ...demoUsers[idx], role };
    return { user: demoUsers[idx] };
  },

  deleteUser(id: number): { success: boolean } {
    demoUsers = demoUsers.filter((u) => u.id !== id);
    return { success: true };
  },
};
