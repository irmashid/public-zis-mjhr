import { z } from 'zod';
import { DEFAULT_HIJRI_YEAR, LIMITS } from './constants';

/**
 * Menyeragamkan input Tahun Hijriah menjadi format "<4 digit> H".
 * Contoh: "1448h" -> "1448 H", " 1448  H " -> "1448 H", "1448" -> "1448 H".
 */
export function normalizeHijriYear(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, ' ');
  const match = cleaned.match(/^(\d{4})\s*H?$/);
  if (match) {
    return `${match[1]} H`;
  }
  return cleaned;
}

export function getReceiptPrefix(hijriYear: string): string {
  const normalized = normalizeHijriYear(hijriYear);
  const yearDigits = normalized.replace(/\D/g, '').slice(0, 4) || DEFAULT_HIJRI_YEAR.replace(/\D/g, '');
  return `ZKT-${yearDigits}-`;
}

export function formatReceiptNumber(hijriYear: string, seq: number): string {
  return `${getReceiptPrefix(hijriYear)}${String(seq).padStart(4, '0')}`;
}

/**
 * Menyensor angka urutan di belakang nomor kwitansi untuk dashboard publik
 * agar urutan internal tidak terekspos. Contoh: "ZKT-1448-0001" -> "ZKT-1448-****".
 */
export function maskReceiptNumber(receiptNumber: string): string {
  return receiptNumber.replace(/-(\d+)$/, (_match, digits: string) => `-${'*'.repeat(digits.length)}`);
}

export const hijriYearSchema = z
  .string()
  .transform(normalizeHijriYear)
  .pipe(
    z.string().regex(/^\d{4} H$/, 'Format Tahun Hijriah harus 4 digit diikuti " H" (contoh: 1448 H)')
  );

export const optionalHijriYearSchema = z
  .string()
  .optional()
  .transform((val) => {
    if (!val || !val.trim()) return undefined;
    return normalizeHijriYear(val);
  })
  .refine(
    (val) => val === undefined || /^\d{4} H$/.test(val),
    'Format Tahun Hijriah harus 4 digit diikuti " H" (contoh: 1448 H)'
  );

export const positiveIntIdParamSchema = z.object({
  id: z
    .string()
    .regex(/^\d+$/, 'ID tidak valid')
    .transform((v) => Number(v))
    .pipe(z.number().int().positive('ID tidak valid')),
});

export const userRoleSchema = z.enum(['superadmin', 'petugas', 'demo']);
export const zakatTypeSchema = z.enum(['uang', 'beras', 'mal']);

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username wajib diisi').max(LIMITS.usernameMaxLength, 'Username terlalu panjang'),
  password: z.string().min(1, 'Password wajib diisi').max(200, 'Password terlalu panjang'),
});

export const updateSettingsSchema = z.object({
  hijriYear: hijriYearSchema,
  moneyPerMuzakki: z
    .number()
    .int('Tarif uang harus bilangan bulat')
    .min(LIMITS.minMoneyPerMuzakki, 'Tarif uang minimal Rp1.000')
    .max(LIMITS.maxMoneyAmount, 'Tarif uang melebihi batas maksimum'),
  ricePerMuzakki: z
    .number()
    .min(LIMITS.minRicePerMuzakki, 'Tarif beras minimal 0,5 Liter')
    .max(LIMITS.maxRicePerMuzakki, 'Tarif beras maksimal 10 Liter'),
});

export const transactionInputSchema = z.object({
  zakatType: zakatTypeSchema,
  muzakkiNames: z
    .array(
      z
        .string()
        .trim()
        .min(1, 'Nama muzakki wajib diisi')
        .max(LIMITS.maxNameLength, `Nama muzakki maksimal ${LIMITS.maxNameLength} karakter`)
    )
    .min(LIMITS.minMuzakkiCount, 'Minimal 1 muzakki')
    .max(LIMITS.maxMuzakkiCount, `Maksimal ${LIMITS.maxMuzakkiCount} muzakki per transaksi`),
  zakatMoneyAmount: z
    .number()
    .int('Nominal zakat harus bilangan bulat')
    .min(0, 'Nominal zakat tidak boleh negatif')
    .max(LIMITS.maxMoneyAmount, 'Nominal zakat melebihi batas maksimum')
    .default(0),
  zakatRiceAmount: z
    .number()
    .min(0, 'Takaran beras tidak boleh negatif')
    .max(LIMITS.maxRicePerMuzakki * LIMITS.maxMuzakkiCount, 'Takaran beras melebihi batas maksimum')
    .default(0),
  infaqAmount: z
    .number()
    .int('Nominal infaq harus bilangan bulat')
    .min(0, 'Nominal infaq tidak boleh negatif')
    .max(LIMITS.maxMoneyAmount, 'Nominal infaq melebihi batas maksimum')
    .default(0),
  amountPaid: z
    .number()
    .int('Uang dibayarkan harus bilangan bulat')
    .min(0, 'Uang dibayarkan tidak boleh negatif')
    .max(LIMITS.maxMoneyAmount, 'Uang dibayarkan melebihi batas maksimum')
    .default(0),
  // Opsional untuk mendeteksi tarif/periode yang berubah saat form sedang diisi.
  hijriYear: optionalHijriYearSchema,
  expectedMoneyPerMuzakki: z.number().int().positive().optional(),
  expectedRicePerMuzakki: z.number().positive().optional(),
  // Opsional untuk mencegah transaksi ganda akibat retry jaringan / double-submit
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'Idempotency key tidak valid')
    .max(128, 'Idempotency key terlalu panjang')
    .optional(),
});

const usernameField = z
  .string()
  .trim()
  .min(LIMITS.usernameMinLength, `Username minimal ${LIMITS.usernameMinLength} karakter`)
  .max(LIMITS.usernameMaxLength, `Username maksimal ${LIMITS.usernameMaxLength} karakter`)
  .regex(/^[a-zA-Z0-9._]+$/, 'Username hanya boleh berisi huruf, angka, titik, atau garis bawah');

const fullNameField = z
  .string()
  .trim()
  .min(2, 'Nama lengkap minimal 2 karakter')
  .max(LIMITS.maxNameLength, `Nama lengkap maksimal ${LIMITS.maxNameLength} karakter`);

export const createUserSchema = z.object({
  username: usernameField,
  password: z.string().min(LIMITS.passwordMinLength, `Password minimal ${LIMITS.passwordMinLength} karakter`).max(200),
  fullName: fullNameField,
  role: userRoleSchema,
});

export const updateUserSchema = z.object({
  username: usernameField,
  fullName: fullNameField,
  currentPassword: z.string().max(200).optional().or(z.literal('')),
  password: z
    .string()
    .min(LIMITS.passwordMinLength, `Password minimal ${LIMITS.passwordMinLength} karakter`)
    .max(200)
    .optional()
    .or(z.literal('')),
});

export const updateRoleSchema = z.object({
  role: userRoleSchema,
});

export const paginationQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 1))
    .refine((n) => Number.isInteger(n) && n >= 1, 'Halaman tidak valid'),
  pageSize: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 10))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 50, 'Ukuran halaman harus 1-50'),
});

export const dashboardQuerySchema = paginationQuerySchema.extend({
  hijriYear: optionalHijriYearSchema,
});

export const publicDashboardQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 1))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 20, 'Halaman publik maksimal 20'),
  pageSize: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : 10))
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 20, 'Ukuran halaman publik harus 1-20'),
  periode: optionalHijriYearSchema,
  hijriYear: optionalHijriYearSchema,
});

export const transactionsQuerySchema = paginationQuerySchema.extend({
  search: z
    .string()
    .optional()
    .transform((v) => (v ? v.trim() : ''))
    .refine((v) => v.length <= LIMITS.maxSearchLength, 'Kata kunci pencarian terlalu panjang'),
  zakatType: z
    .string()
    .optional()
    .transform((v) => (!v || v === 'all' ? undefined : v))
    .refine(
      (v) => v === undefined || v === 'uang' || v === 'beras' || v === 'mal',
      'Jenis zakat tidak valid'
    ),
  hijriYear: optionalHijriYearSchema,
  all: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

export type UserRole = z.infer<typeof userRoleSchema>;
export type ZakatType = z.infer<typeof zakatTypeSchema>;
