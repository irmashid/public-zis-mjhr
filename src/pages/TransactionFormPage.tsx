import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useReactToPrint } from 'react-to-print';
import { Printer, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { api, ApiError, Transaction, TransactionMuzakki, ZakatType } from '@/lib/api';
import { cn, formatLiter, formatRupiah, formatThousands, parseDigits } from '@/lib/utils';
import { ReceiptPrint, RECEIPT_PAGE_STYLE } from '@/components/ReceiptPrint';
import { calculateTransaction } from '@shared/calculate';
import { LIMITS } from '@shared/constants';

export function TransactionFormPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const printRef = useRef<HTMLDivElement>(null);
  const nameInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const infaqInputRef = useRef<HTMLInputElement>(null);

  const { data: meData } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
  });

  const {
    data: settingsData,
    isLoading: settingsLoading,
    isError: settingsError,
    refetch: refetchSettings,
  } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const activeSetting = settingsData?.setting ?? null;
  const moneyPerMuzakki = activeSetting?.moneyPerMuzakki ?? 0;
  const ricePerMuzakki = activeSetting?.ricePerMuzakki ?? 0;

  const initialTypeParam = searchParams.get('type');
  const validInitialType: ZakatType =
    initialTypeParam === 'uang' || initialTypeParam === 'beras' || initialTypeParam === 'mal'
      ? initialTypeParam
      : 'uang';

  const [zakatType, setZakatType] = useState<ZakatType>(validInitialType);

  useEffect(() => {
    const param = searchParams.get('type');
    if (param === 'uang' || param === 'beras' || param === 'mal') {
      setZakatType(param);
    }
  }, [searchParams]);

  const [muzakkiCountInput, setMuzakkiCountInput] = useState<string>('');
  const [countError, setCountError] = useState<string | null>(null);
  const [muzakkiNames, setMuzakkiNames] = useState<string[]>([]);
  const [malAmount, setMalAmount] = useState<number>(0);
  const [infaqAmount, setInfaqAmount] = useState<number>(0);
  const [amountPaid, setAmountPaid] = useState<number>(0);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedResult, setSavedResult] = useState<{
    transaction: Transaction;
    muzakkis: TransactionMuzakki[];
  } | null>(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: savedResult?.transaction.receiptNumber || 'Kwitansi-Zakat',
    pageStyle: RECEIPT_PAGE_STYLE,
  });

  const muzakkiCount = parseInt(muzakkiCountInput, 10) || 0;

  const handleCountChange = (raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    setMuzakkiCountInput(digitsOnly);

    if (!digitsOnly) {
      setCountError(null);
      setMuzakkiNames([]);
      return;
    }

    const val = parseInt(digitsOnly, 10);
    if (val < 1) {
      setCountError('Minimal 1 jiwa.');
      setMuzakkiNames([]);
      return;
    }
    if (val > 15) {
      setCountError('Maksimal 15 jiwa per transaksi.');
      setMuzakkiNames([]);
      return;
    }

    setCountError(null);
    setMuzakkiNames((prev) => {
      const next = [...prev];
      if (next.length < val) {
        while (next.length < val) next.push('');
      } else if (next.length > val) {
        next.length = val;
      }
      return next;
    });
  };

  const handleNameChange = (index: number, value: string) => {
    setMuzakkiNames((prev) => {
      const next = [...prev];
      next[index] = value.toUpperCase();
      return next;
    });
  };

  const calc = calculateTransaction({
    zakatType,
    muzakkiCount,
    moneyPerMuzakki,
    ricePerMuzakki,
    zakatMoneyAmount: zakatType === 'mal' ? malAmount : 0,
    infaqAmount,
    amountPaid,
  });

  const { zakatMoneyAmount, zakatRiceAmount, totalMoneyDue } = calc;
  const isAmountPaidDisabled = zakatType === 'beras' && infaqAmount === 0;
  const effectiveAmountPaid = calc.amountPaid;
  const changeAmount = effectiveAmountPaid - totalMoneyDue;
  const isUnderpaid = !isAmountPaidDisabled && changeAmount < 0;
  const showNeutralChangeHelper =
    muzakkiCount === 0 || (zakatType === 'mal' && malAmount === 0);
  const canSubmit =
    calc.ok &&
    muzakkiCount >= 1 &&
    muzakkiNames.length === muzakkiCount &&
    muzakkiNames.every((n) => n.trim().length > 0) &&
    Boolean(activeSetting) &&
    !countError &&
    !submitting;

  let disabledReason: string | null = null;
  if (submitting) {
    disabledReason = 'Sedang menyimpan transaksi...';
  } else if (!activeSetting) {
    disabledReason = 'Pengaturan zakat belum tersedia';
  } else if (countError) {
    disabledReason = countError;
  } else if (muzakkiCount < 1) {
    disabledReason = 'Mohon isi jumlah muzakki terlebih dahulu';
  } else if (zakatType === 'mal' && malAmount <= 0) {
    disabledReason = 'Mohon isi nominal zakat mal terlebih dahulu';
  } else if (muzakkiNames.some((n) => !n.trim())) {
    disabledReason = 'Mohon lengkapi seluruh nama muzakki';
  } else if (isUnderpaid) {
    disabledReason = `Uang yang dibayarkan masih kurang ${formatRupiah(Math.abs(changeAmount))}`;
  } else if (!calc.ok) {
    disabledReason = calc.error || 'Periksa kembali rincian pembayaran';
  }

  useEffect(() => {
    if (!savedResult) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSavedResult(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [savedResult]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!activeSetting) {
      setErrorMsg('Pengaturan zakat belum dibuat oleh Administrator.');
      return;
    }

    if (countError || muzakkiCount < LIMITS.minMuzakkiCount || muzakkiCount > LIMITS.maxMuzakkiCount) {
      setErrorMsg(`Jumlah muzakki harus antara ${LIMITS.minMuzakkiCount} hingga ${LIMITS.maxMuzakkiCount} jiwa.`);
      return;
    }

    const trimmedNames = muzakkiNames.map((n) => n.trim());
    if (trimmedNames.some((n) => !n)) {
      setErrorMsg('Seluruh kolom nama muzakki wajib diisi.');
      return;
    }

    if (!calc.ok) {
      setErrorMsg(calc.error || 'Perhitungan transaksi tidak valid.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createTransaction({
        zakatType,
        muzakkiNames: trimmedNames,
        zakatMoneyAmount,
        zakatRiceAmount,
        infaqAmount,
        amountPaid: effectiveAmountPaid,
        hijriYear: activeSetting.hijriYear,
        expectedMoneyPerMuzakki: activeSetting.moneyPerMuzakki,
        expectedRicePerMuzakki: activeSetting.ricePerMuzakki,
        idempotencyKey,
      });
      setSavedResult(res);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['settings'] });
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSavedResult(null);
    setMuzakkiCountInput('');
    setCountError(null);
    setMuzakkiNames([]);
    setMalAmount(0);
    setInfaqAmount(0);
    setAmountPaid(0);
    setIdempotencyKey(crypto.randomUUID());
    setErrorMsg(null);
  };

  const hijriDigits = activeSetting?.hijriYear?.replace(/\D/g, '') || 'XXXX';

  const tabOptions: { id: ZakatType; label: string }[] = [
    { id: 'uang', label: 'Zakat Fitrah Uang' },
    { id: 'beras', label: 'Zakat Fitrah Beras' },
    { id: 'mal', label: 'Zakat Mal' },
  ];

  return (
    <div className="space-y-2.5">
      {settingsError ? (
        <div className="px-3 py-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#A80000]" />
            <span>
              Gagal memuat pengaturan zakat. Periksa koneksi atau coba lagi sebelum mencatat transaksi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => refetchSettings()}
            className="h-6 px-2.5 rounded-[2px] bg-white border border-[#DF9A9A] hover:bg-[#FFF5F5] text-[#A80000] text-[11.5px] font-semibold cursor-pointer shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      ) : (
        !settingsLoading &&
        !activeSetting && (
          <div className="px-3 py-2 rounded-[2px] bg-[#FDF6EC] border border-[#DFC18D] text-[#7A4200] text-[12px] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#9C4A00]" />
            <span>
              Pengaturan zakat belum dibuat. Silakan minta Administrator mengatur Tahun Hijriah dan nominal zakat terlebih dahulu sebelum mencatat transaksi.
            </span>
          </div>
        )
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] font-medium flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Document Window Frame */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden"
      >
        {/* Window Title Bar */}
        <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between gap-2">
          <h1 className="text-[13px] font-semibold text-[#1B2620]">
            Dokumen Penerimaan Zakat | Input Baru
          </h1>
          <span className="text-[11.5px] font-semibold text-[#0D6431] tabular-nums">
            Periode {activeSetting?.hijriYear || 'Belum diatur'}
          </span>
        </div>

        {/* Document Header Metadata Strip */}
        <div className="bg-[#F2F5F2] border-b border-[#BAC3BD] px-3 py-2 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 text-[11.5px]">
          <div className="flex items-center sm:justify-start gap-1.5 min-w-0">
            <span className="text-[#55625B] shrink-0">Jenis Dokumen:</span>
            <span className="font-semibold text-[#1B2620] truncate">Kwitansi ZIS (Baru)</span>
          </div>
          <div className="flex items-center sm:justify-center gap-1.5 min-w-0">
            <span className="text-[#55625B] shrink-0">No. Kwitansi:</span>
            <span className="font-semibold text-[#1B2620] tabular-nums truncate">
              Otomatis (ZKT-{hijriDigits}-XXXX)
            </span>
          </div>
          <div className="flex items-center sm:justify-end gap-1.5 min-w-0">
            <span className="text-[#55625B] shrink-0">Petugas Penerima:</span>
            <span className="font-semibold text-[#1B2620] truncate">
              {meData?.user?.fullName || '-'}
            </span>
          </div>
        </div>

        {/* Tab Jenis Zakat */}
        <div
          className="bg-[#EBEEEB] px-3 pt-2 border-b border-[#9FA9A2] flex flex-wrap gap-1"
          role="tablist"
          aria-label="Jenis Zakat"
        >
          {tabOptions.map((tab) => {
            const active = zakatType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setZakatType(tab.id);
                  setErrorMsg(null);
                }}
                className={cn(
                  'px-3 py-1.5 rounded-t-[2px] text-[12px] cursor-pointer transition-colors',
                  active
                    ? 'bg-white border border-[#9FA9A2] border-b-white -mb-px border-t-2 border-t-[#107E3E] text-[#0B4D26] font-semibold'
                    : 'bg-[#E3E7E3] border border-[#B8C1BB] border-b-0 text-[#44514A] hover:bg-[#EFF2EF]'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Grid Formulir 2 Kolom */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-2.5 p-3 border-b border-[#CFD5D1] bg-white items-start">
          {/* Kolom Kiri: Jumlah Muzakki -> Nominal Zakat Mal (opsional) -> Nominal Zakat -> Infaq */}
          <div className="space-y-2.5">
            {/* Row 1 Left: Jumlah Muzakki */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-center gap-1.5">
              <label htmlFor="tx-muzakki-count" className="text-[11.5px] font-semibold text-[#1B2620]">
                Jumlah Muzakki (Jiwa):
              </label>
              <div>
                <div className="relative">
                  <input
                    id="tx-muzakki-count"
                    type="text"
                    inputMode="numeric"
                    value={muzakkiCountInput}
                    onChange={(e) => handleCountChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        nameInputRefs.current[0]?.focus();
                      }
                    }}
                    placeholder="Masukkan jumlah (1-15)"
                    className={cn(
                      'w-full h-7 pl-2 pr-7 rounded-[2px] border text-[12px] tabular-nums text-[#1B2620] bg-white placeholder:text-[#55625B] focus:outline-none',
                      countError
                        ? 'border-[#A80000] focus:border-[#A80000]'
                        : 'border-[#8E9992] focus:border-[#107E3E] focus:bg-[#FFFCE8]'
                    )}
                  />
                  {muzakkiCountInput !== '' && (
                    <button
                      type="button"
                      onClick={() => handleCountChange('')}
                      aria-label="Hapus jumlah muzakki"
                      title="Hapus jumlah muzakki"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {countError && <p className="text-[11px] text-[#A80000] mt-0.5">{countError}</p>}
              </div>
            </div>

            {zakatType === 'mal' && (
              <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-center gap-1.5">
                <label htmlFor="tx-mal-amount" className="text-[11.5px] font-semibold text-[#1B2620]">
                  Nominal Zakat Mal (Rp):
                </label>
                <div className="relative">
                  <input
                    id="tx-mal-amount"
                    type="text"
                    inputMode="numeric"
                    value={formatThousands(malAmount)}
                    onChange={(e) => setMalAmount(parseDigits(e.target.value))}
                    placeholder="Contoh: 750.000"
                    className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
                  />
                  {malAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setMalAmount(0)}
                      aria-label="Hapus nominal zakat mal"
                      title="Hapus nominal zakat mal"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Row 2/3 Left: Nominal Zakat */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-start gap-1.5 xl:min-h-[56px]">
              <span className="text-[11.5px] font-semibold text-[#1B2620] sm:pt-1">
                Nominal Zakat:
              </span>
              <div>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={
                    zakatType === 'beras'
                      ? formatLiter(zakatRiceAmount)
                      : formatRupiah(zakatMoneyAmount)
                  }
                  aria-label="Nominal Zakat Terhitung"
                  className="w-full h-7 px-2 rounded-[2px] border border-[#B8C1BB] bg-[#ECEFEC] text-[12px] font-semibold tabular-nums text-[#24312A]"
                />
                {zakatType !== 'mal' && (
                  <p className="text-[11px] text-[#55625B] tabular-nums mt-0.5">
                    ({muzakkiCount} &times;{' '}
                    {zakatType === 'beras'
                      ? formatLiter(ricePerMuzakki)
                      : formatRupiah(moneyPerMuzakki)}
                    )
                  </p>
                )}
              </div>
            </div>

            {/* Row 3/4 Left: Infaq / Shodaqoh */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-start gap-1.5">
              <label htmlFor="tx-infaq-amount" className="text-[11.5px] font-semibold text-[#1B2620] sm:pt-1">
                Infaq / Shodaqoh (Rp):
              </label>
              <div className="space-y-1">
                <div className="relative">
                  <input
                    ref={infaqInputRef}
                    id="tx-infaq-amount"
                    type="text"
                    inputMode="numeric"
                    value={formatThousands(infaqAmount)}
                    onChange={(e) => setInfaqAmount(parseDigits(e.target.value))}
                    placeholder="0"
                    className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
                  />
                  {infaqAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setInfaqAmount(0)}
                      aria-label="Hapus nominal infaq"
                      title="Hapus nominal infaq"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: '+10rb', amount: 10_000 },
                    { label: '+20rb', amount: 20_000 },
                    { label: '+50rb', amount: 50_000 },
                    { label: '+100rb', amount: 100_000 },
                  ].map((chip) => (
                    <button
                      key={chip.amount}
                      type="button"
                      onClick={() => setInfaqAmount((prev) => prev + chip.amount)}
                      className="h-6 px-1 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[11px] font-semibold tabular-nums cursor-pointer"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Kolom Kanan: Total Zakat & Infaq -> Uang Yang Dibayarkan -> Kembalian */}
          <div className="space-y-2.5">
            {/* Row 1 Right: Total Zakat & Infaq */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-[#1B2620]">
                Total Zakat &amp; Infaq:
              </span>
              <input
                type="text"
                readOnly
                tabIndex={-1}
                value={
                  zakatType === 'beras'
                    ? infaqAmount > 0
                      ? `${formatLiter(zakatRiceAmount)} + ${formatRupiah(infaqAmount)}`
                      : formatLiter(zakatRiceAmount)
                    : formatRupiah(totalMoneyDue)
                }
                aria-label="Total Zakat dan Infaq"
                className="w-full h-7 px-2 rounded-[2px] border border-[#B8C1BB] bg-[#ECEFEC] text-[13px] font-semibold tabular-nums text-[#1B2620]"
              />
            </div>

            {zakatType === 'mal' && (
              <div aria-hidden="true" className="hidden xl:block xl:h-7" />
            )}

            {/* Row 2/3 Right: Uang Yang Dibayarkan */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-start gap-1.5 xl:min-h-[56px]">
              <label htmlFor="tx-amount-paid" className="text-[11.5px] font-semibold text-[#1B2620] sm:pt-1">
                Uang Yang Dibayarkan (Rp):
              </label>
              <div className="space-y-1">
                <div className="relative">
                  <input
                    id="tx-amount-paid"
                    type="text"
                    inputMode="numeric"
                    disabled={isAmountPaidDisabled}
                    value={isAmountPaidDisabled ? '' : formatThousands(amountPaid)}
                    onChange={(e) => setAmountPaid(parseDigits(e.target.value))}
                    placeholder={isAmountPaidDisabled ? 'Nonaktif (Infaq Rp0)' : 'Masukkan nominal uang'}
                    className={cn(
                      'w-full h-7 pl-2 pr-7 rounded-[2px] border text-[12px] tabular-nums focus:outline-none',
                      isAmountPaidDisabled
                        ? 'bg-[#ECEFEC] border-[#B8C1BB] text-[#55625B] cursor-not-allowed'
                        : 'bg-white border-[#8E9992] text-[#1B2620] focus:border-[#107E3E] focus:bg-[#FFFCE8]'
                    )}
                  />
                  {!isAmountPaidDisabled && amountPaid > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountPaid(0)}
                      aria-label="Hapus uang yang dibayarkan"
                      title="Hapus uang yang dibayarkan"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {!isAmountPaidDisabled && (
                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      disabled={totalMoneyDue <= 0}
                      onClick={() => setAmountPaid(totalMoneyDue)}
                      className={cn(
                        'h-6 px-1 rounded-[2px] border text-[11px] font-semibold truncate',
                        totalMoneyDue <= 0
                          ? 'border-[#CFD5D1] bg-[#EFF2EF] text-[#55625B] opacity-60 cursor-not-allowed'
                          : amountPaid === totalMoneyDue
                          ? 'bg-[#E6F4EC] border-[#107E3E] text-[#0B4D26] cursor-pointer'
                          : 'border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] cursor-pointer'
                      )}
                    >
                      Uang Pas
                    </button>
                    {[
                      { label: '+50rb', amount: 50_000 },
                      { label: '+100rb', amount: 100_000 },
                      { label: '+200rb', amount: 200_000 },
                    ].map((chip) => (
                      <button
                        key={chip.amount}
                        type="button"
                        onClick={() => setAmountPaid((prev) => prev + chip.amount)}
                        className="h-6 px-1 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[11px] font-semibold tabular-nums cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Row 3/4 Right: Kembalian */}
            <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-center gap-1.5">
              <span className="text-[11.5px] font-semibold text-[#1B2620]">
                {isUnderpaid ? 'Kurang Bayar:' : 'Kembalian:'}
              </span>
              <input
                type="text"
                readOnly
                tabIndex={-1}
                value={
                  isAmountPaidDisabled || showNeutralChangeHelper
                    ? 'Rp 0'
                    : formatRupiah(Math.abs(changeAmount))
                }
                aria-label="Kembalian"
                className={cn(
                  'w-full h-7 px-2 rounded-[2px] border border-[#B8C1BB] bg-[#ECEFEC] text-[12px] font-semibold tabular-nums',
                  isUnderpaid
                    ? 'text-[#A80000]'
                    : !isAmountPaidDisabled && !showNeutralChangeHelper
                    ? 'text-[#107E3E]'
                    : 'text-[#24312A]'
                )}
              />
            </div>
          </div>
        </div>

        {/* Notice Strip bin/binti */}
        <div className="bg-[#FDF6EC] border-b border-[#DFC18D] py-1 px-3 text-[11px] text-[#7A4200] flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#9A6B00]" />
          <p>
            Mohon cantumkan <strong>nama lengkap muzakki saja</strong> tanpa <strong>&ldquo;bin/binti&rdquo;</strong> agar tata letak kwitansi tetap rapi.
          </p>
        </div>

        {/* Line-Item Matrix: Daftar Nama Muzakki */}
        <div>
          <div className="h-7 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between text-[11.5px] font-semibold text-[#1B2620]">
            <span>Daftar Nama Muzakki ({muzakkiCount} Orang)</span>
            <span className="text-[11px] font-normal text-[#55625B]">
              Tekan Enter untuk pindah ke baris berikutnya
            </span>
          </div>

          {muzakkiNames.length === 0 ? (
            <div className="py-5 px-3 text-center text-[12px] text-[#55625B] bg-white">
              Isi jumlah muzakki di atas untuk menampilkan baris input nama muzakki.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F2F5F2] border-b border-[#B8C1BB] h-7 text-[11.5px] font-semibold text-[#1B2620]">
                    <th className="w-9 px-2 text-right border-r border-[#D6DDD8]">#</th>
                    <th className="px-2.5 border-r border-[#D6DDD8]">Nama Lengkap Muzakki (Tanpa bin/binti)</th>
                    <th className="w-28 px-2.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="text-[12px] bg-white">
                  {muzakkiNames.map((name, idx) => {
                    const filled = name.trim().length > 0;
                    return (
                      <tr key={idx} className="border-b border-[#D6DDD8] even:bg-[#F7F9F7]">
                        <td className="w-9 py-1 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="p-1 border-r border-[#D6DDD8]">
                          <div className="relative">
                            <input
                              ref={(el) => {
                                nameInputRefs.current[idx] = el;
                              }}
                              type="text"
                              required
                              value={name}
                              onChange={(e) => handleNameChange(idx, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (idx < muzakkiNames.length - 1) {
                                    nameInputRefs.current[idx + 1]?.focus();
                                  } else {
                                    infaqInputRef.current?.focus();
                                  }
                                }
                              }}
                              aria-label={`Nama lengkap muzakki ke-${idx + 1}`}
                              placeholder={`Nama lengkap muzakki ke-${idx + 1}`}
                              className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] uppercase text-[#1B2620]"
                            />
                            {name !== '' && (
                              <button
                                type="button"
                                onClick={() => handleNameChange(idx, '')}
                                aria-label={`Hapus nama muzakki ke-${idx + 1}`}
                                title={`Hapus nama muzakki ke-${idx + 1}`}
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-1 px-2.5 text-center whitespace-nowrap text-[11px] font-semibold">
                          {filled ? (
                            <span className="text-[#107E3E]">Lengkap</span>
                          ) : (
                            <span className="text-[#7D470C]">Wajib diisi</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Docked Document Action Footer */}
        <div className="bg-[#EBEEEB] border-t border-[#9DA7A0] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[12px] font-semibold text-[#1B2620] tabular-nums">
              Total Zakat &amp; Infaq:{' '}
              {zakatType === 'beras'
                ? infaqAmount > 0
                  ? `${formatLiter(zakatRiceAmount)} + ${formatRupiah(infaqAmount)}`
                  : formatLiter(zakatRiceAmount)
                : formatRupiah(totalMoneyDue)}
            </span>
            {disabledReason ? (
              <span className="ml-2 text-[11px] text-[#55625B]">&mdash; {disabledReason}</span>
            ) : (
              <span className="ml-2 text-[11px] text-[#107E3E] font-semibold">&mdash; Siap disimpan &amp; dicetak</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[12px] font-semibold text-[#1B2620] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={cn(
                'h-7 px-3.5 rounded-[2px] border text-[12px] font-semibold transition-colors',
                !canSubmit
                  ? 'bg-[#ECEFEC] text-[#68736D] border-[#B8C1BB] cursor-not-allowed'
                  : 'bg-[#107E3E] border-[#0A4A24] hover:bg-[#0D6431] text-white cursor-pointer'
              )}
            >
              {submitting ? 'Menyimpan...' : 'Simpan & Cetak Kwitansi'}
            </button>
          </div>
        </div>
      </form>

      {/* Modal Sukses & Cetak Kwitansi */}
      {savedResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tx-success-title"
          className="fixed inset-0 z-50 bg-[#1B2620]/45 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-[#727F77] rounded-[2px] shadow-lg max-w-4xl w-full overflow-hidden">
            <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#88DFAA] shrink-0" />
                <h3 id="tx-success-title" className="text-[12.5px] font-semibold text-white tabular-nums truncate">
                  Transaksi Tersimpan &mdash; {savedResult.transaction.receiptNumber}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  autoFocus
                  onClick={() => handlePrint()}
                  className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[11.5px] font-semibold cursor-pointer"
                >
                  <Printer className="w-3 h-3" />
                  <span>Cetak Kwitansi (A5)</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="h-6 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[11.5px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
                >
                  Transaksi Baru
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="h-6 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[11.5px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
                >
                  Kembali
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#E2E6E3] overflow-x-auto">
              <ReceiptPrint
                ref={printRef}
                transaction={savedResult.transaction}
                muzakkis={savedResult.muzakkis}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
