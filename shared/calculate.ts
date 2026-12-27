import type { ZakatType } from './schemas';

export interface CalculateTransactionInput {
  zakatType: ZakatType;
  muzakkiCount: number;
  moneyPerMuzakki: number;
  ricePerMuzakki: number;
  zakatMoneyAmount?: number;
  infaqAmount?: number;
  amountPaid?: number;
}

export interface CalculateTransactionResult {
  ok: boolean;
  error?: string;
  zakatMoneyAmount: number;
  zakatRiceAmount: number;
  totalMoneyDue: number;
  amountPaid: number;
  changeAmount: number;
}

/**
 * Rumus murni perhitungan transaksi zakat.
 * Dipakai bersama oleh frontend (TransactionFormPage & edit modal),
 * backend (POST /transactions & PUT /transactions/:id), dan demoStore.
 */
export function calculateTransaction(
  input: CalculateTransactionInput
): CalculateTransactionResult {
  const muzakkiCount = Math.max(0, Math.floor(input.muzakkiCount));
  const infaqAmount = Math.max(0, Math.floor(input.infaqAmount ?? 0));
  const rawPaid = Math.max(0, Math.floor(input.amountPaid ?? 0));

  let zakatMoneyAmount = 0;
  let zakatRiceAmount = 0;
  let totalMoneyDue = 0;
  let amountPaid = rawPaid;
  let error: string | undefined;

  if (input.zakatType === 'uang') {
    zakatMoneyAmount = muzakkiCount * input.moneyPerMuzakki;
    totalMoneyDue = zakatMoneyAmount + infaqAmount;
    if (amountPaid < totalMoneyDue) {
      error = 'Uang yang dibayarkan tidak boleh kurang dari Total Yang Harus Dibayar.';
    }
  } else if (input.zakatType === 'beras') {
    zakatRiceAmount = Number((muzakkiCount * input.ricePerMuzakki).toFixed(2));
    totalMoneyDue = infaqAmount;
    if (infaqAmount === 0) {
      amountPaid = 0;
    } else if (amountPaid < infaqAmount) {
      error = 'Uang yang dibayarkan tidak boleh kurang dari nominal Infaq.';
    }
  } else if (input.zakatType === 'mal') {
    const manualMoney = Math.max(0, Math.floor(input.zakatMoneyAmount ?? 0));
    zakatMoneyAmount = manualMoney;
    totalMoneyDue = zakatMoneyAmount + infaqAmount;
    if (manualMoney <= 0) {
      error = 'Nominal Zakat Mal harus lebih dari 0.';
    } else if (amountPaid < totalMoneyDue) {
      error = 'Uang yang dibayarkan tidak boleh kurang dari Total Yang Harus Dibayar.';
    }
  }

  const changeAmount = Math.max(0, amountPaid - totalMoneyDue);

  return {
    ok: !error,
    error,
    zakatMoneyAmount,
    zakatRiceAmount,
    totalMoneyDue,
    amountPaid,
    changeAmount,
  };
}
