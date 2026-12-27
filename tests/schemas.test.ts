import { describe, expect, it } from 'vitest';
import {
  createUserSchema,
  formatReceiptNumber,
  getReceiptPrefix,
  maskReceiptNumber,
  normalizeHijriYear,
  positiveIntIdParamSchema,
  transactionInputSchema,
  updateSettingsSchema,
} from '../shared/schemas';

describe('shared/schemas', () => {
  it('menyeragamkan format tahun hijriah', () => {
    expect(normalizeHijriYear('1448h')).toBe('1448 H');
    expect(normalizeHijriYear('  1448  H  ')).toBe('1448 H');
    expect(normalizeHijriYear('1448')).toBe('1448 H');
    expect(normalizeHijriYear('1447 H')).toBe('1447 H');
  });

  it('memvalidasi updateSettingsSchema dengan normalisasi tahun dan batas atas', () => {
    const valid = updateSettingsSchema.safeParse({
      hijriYear: '1448h',
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.hijriYear).toBe('1448 H');
    }

    const tooMuchRice = updateSettingsSchema.safeParse({
      hijriYear: '1448 H',
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 15,
    });
    expect(tooMuchRice.success).toBe(false);

    const badYear = updateSettingsSchema.safeParse({
      hijriYear: '14 H',
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
    });
    expect(badYear.success).toBe(false);
  });

  it('memformat dan menyensor nomor kwitansi', () => {
    expect(getReceiptPrefix('1448h')).toBe('ZKT-1448-');
    expect(formatReceiptNumber('1448 H', 1)).toBe('ZKT-1448-0001');
    expect(formatReceiptNumber('1448h', 42)).toBe('ZKT-1448-0042');
    expect(maskReceiptNumber('ZKT-1448-0001')).toBe('ZKT-1448-****');
    expect(maskReceiptNumber('ZKT-1447-12345')).toBe('ZKT-1447-*****');
  });

  it('menolak id non-numerik seperti 12abc', () => {
    expect(positiveIntIdParamSchema.safeParse({ id: '12' }).success).toBe(true);
    expect(positiveIntIdParamSchema.safeParse({ id: '12abc' }).success).toBe(false);
    expect(positiveIntIdParamSchema.safeParse({ id: '0' }).success).toBe(false);
    expect(positiveIntIdParamSchema.safeParse({ id: '-5' }).success).toBe(false);
  });

  it('menegakkan batas panjang nama dan nominal transaksi', () => {
    const longName = 'A'.repeat(101);
    const badName = transactionInputSchema.safeParse({
      zakatType: 'uang',
      muzakkiNames: [longName],
      amountPaid: 50000,
    });
    expect(badName.success).toBe(false);

    const hugeMoney = transactionInputSchema.safeParse({
      zakatType: 'mal',
      muzakkiNames: ['BUDI'],
      zakatMoneyAmount: 2_000_000_000,
      amountPaid: 2_000_000_000,
    });
    expect(hugeMoney.success).toBe(false);
  });

  it('menegakkan panjang password minimal 12 dan pola username', () => {
    expect(
      createUserSchema.safeParse({
        username: 'petugas_1',
        password: 'PasswordKuat#2026',
        fullName: 'Petugas Satu',
        role: 'petugas',
      }).success
    ).toBe(true);

    expect(
      createUserSchema.safeParse({
        username: 'petugas_1',
        password: 'password123',
        fullName: 'Petugas Satu',
        role: 'petugas',
      }).success
    ).toBe(false);

    expect(
      createUserSchema.safeParse({
        username: 'bad user!',
        password: 'PasswordKuat#2026',
        fullName: 'Bad User',
        role: 'petugas',
      }).success
    ).toBe(false);
  });
});
