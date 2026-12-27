import { describe, expect, it } from 'vitest';
import { calculateTransaction } from '../shared/calculate';

describe('calculateTransaction', () => {
  it('Zakat Fitrah Uang: 3 jiwa x Rp50.000 = Rp150.000, dibayar Rp200.000 kembalian Rp50.000', () => {
    const res = calculateTransaction({
      zakatType: 'uang',
      muzakkiCount: 3,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      infaqAmount: 0,
      amountPaid: 200000,
    });
    expect(res.ok).toBe(true);
    expect(res.zakatMoneyAmount).toBe(150000);
    expect(res.zakatRiceAmount).toBe(0);
    expect(res.totalMoneyDue).toBe(150000);
    expect(res.amountPaid).toBe(200000);
    expect(res.changeAmount).toBe(50000);
  });

  it('Zakat Fitrah Uang dengan infaq dan kurang bayar ditolak', () => {
    const res = calculateTransaction({
      zakatType: 'uang',
      muzakkiCount: 2,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      infaqAmount: 25000,
      amountPaid: 100000,
    });
    expect(res.ok).toBe(false);
    expect(res.totalMoneyDue).toBe(125000);
    expect(res.error).toContain('Total Yang Harus Dibayar');
  });

  it('Zakat Fitrah Beras tanpa infaq: 3 jiwa x 3,5 Liter = 10,5 Liter, amountPaid dipaksa 0', () => {
    const res = calculateTransaction({
      zakatType: 'beras',
      muzakkiCount: 3,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      infaqAmount: 0,
      amountPaid: 50000,
    });
    expect(res.ok).toBe(true);
    expect(res.zakatRiceAmount).toBe(10.5);
    expect(res.zakatMoneyAmount).toBe(0);
    expect(res.totalMoneyDue).toBe(0);
    expect(res.amountPaid).toBe(0);
    expect(res.changeAmount).toBe(0);
  });

  it('Zakat Fitrah Beras dengan infaq: bayar kurang dari infaq ditolak', () => {
    const res = calculateTransaction({
      zakatType: 'beras',
      muzakkiCount: 3,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      infaqAmount: 30000,
      amountPaid: 20000,
    });
    expect(res.ok).toBe(false);
    expect(res.totalMoneyDue).toBe(30000);
    expect(res.error).toContain('Infaq');
  });

  it('Zakat Fitrah Beras dengan infaq: bayar lebih menghitung kembalian', () => {
    const res = calculateTransaction({
      zakatType: 'beras',
      muzakkiCount: 4,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      infaqAmount: 30000,
      amountPaid: 50000,
    });
    expect(res.ok).toBe(true);
    expect(res.zakatRiceAmount).toBe(14);
    expect(res.totalMoneyDue).toBe(30000);
    expect(res.changeAmount).toBe(20000);
  });

  it('Zakat Mal: Rp750.000 dibayar Rp800.000 dengan kembalian Rp50.000', () => {
    const res = calculateTransaction({
      zakatType: 'mal',
      muzakkiCount: 1,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      zakatMoneyAmount: 750000,
      infaqAmount: 0,
      amountPaid: 800000,
    });
    expect(res.ok).toBe(true);
    expect(res.zakatMoneyAmount).toBe(750000);
    expect(res.totalMoneyDue).toBe(750000);
    expect(res.changeAmount).toBe(50000);
  });

  it('Zakat Mal: nominal 0 ditolak', () => {
    const res = calculateTransaction({
      zakatType: 'mal',
      muzakkiCount: 1,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 3.5,
      zakatMoneyAmount: 0,
      infaqAmount: 0,
      amountPaid: 0,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Zakat Mal');
  });

  it('Zakat Fitrah Beras tidak mengalami floating point noise', () => {
    const res = calculateTransaction({
      zakatType: 'beras',
      muzakkiCount: 3,
      moneyPerMuzakki: 50000,
      ricePerMuzakki: 2.7,
      infaqAmount: 0,
      amountPaid: 0,
    });
    expect(res.zakatRiceAmount).toBe(8.1);
  });
});
