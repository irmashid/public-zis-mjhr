import React from 'react';
import { Transaction, TransactionMuzakki } from '@/lib/api';
import { formatDateTime, formatLiter, formatRupiah } from '@/lib/utils';
import { ORGANIZATION, ZAKAT_TYPE_LABEL } from '@shared/constants';

export const RECEIPT_PAGE_STYLE = '@page { size: 210mm 148.5mm; margin: 8mm; }';

interface ReceiptPrintProps {
  transaction: Transaction;
  muzakkis: TransactionMuzakki[];
}

export const ReceiptPrint = React.forwardRef<HTMLDivElement, ReceiptPrintProps>(
  ({ transaction, muzakkis }, ref) => {
    const hasLongNames = muzakkis.some((m) => m.name.length >= 24);
    const isDenseList = muzakkis.length > 10 || hasLongNames;

    return (
      <div
        ref={ref}
        style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
        className="w-[194mm] max-h-[132mm] min-h-[126mm] bg-white text-black px-3.5 py-2.5 font-sans text-[10pt] leading-snug mx-auto flex flex-col justify-between overflow-hidden"
      >
        <div>
          {/* Kop Kwitansi */}
          <div className="flex items-center gap-3.5 pb-2 border-b-[3px] border-double border-black">
            <img
              src={ORGANIZATION.logoPath}
              alt={ORGANIZATION.logoAlt}
              className="w-12 h-12 object-contain brightness-0 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <h1 className="text-[11.5pt] font-bold uppercase tracking-wide leading-tight">
                {ORGANIZATION.committeeTitle}
              </h1>
              <h2 className="text-[10.5pt] font-semibold leading-tight">
                {ORGANIZATION.name}
              </h2>
              <p className="text-[8pt] mt-0.5 text-black leading-tight">
                {ORGANIZATION.address}
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[8pt] uppercase tracking-wider font-semibold">Kwitansi Resmi</div>
              <div className="font-mono text-[10.5pt] font-bold">{transaction.receiptNumber}</div>
            </div>
          </div>

          {/* Identitas Transaksi */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 py-1.5 border-b border-black text-[9pt]">
            <div className="flex justify-between gap-2">
              <span className="text-black">Tanggal Transaksi</span>
              <span className="font-medium text-right">{formatDateTime(transaction.createdAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black">Tahun Hijriah</span>
              <span className="font-medium">{transaction.hijriYear}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black">Jenis Zakat</span>
              <span className="font-semibold">{ZAKAT_TYPE_LABEL[transaction.zakatType]}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-black">Jumlah Muzakki</span>
              <span className="font-medium tabular-nums">{transaction.muzakkiCount} Jiwa</span>
            </div>
          </div>

          {/* Daftar Muzakki (Grid 3 Kolom, nama tidak dipotong diam-diam) */}
          <div className="py-1.5 border-b border-black">
            <div className="text-[8.5pt] font-semibold uppercase tracking-wider mb-1">
              Daftar Nama Muzakki:
            </div>
            <div
              className={`grid grid-flow-col grid-rows-5 auto-cols-fr gap-x-3 gap-y-0.5 ${
                isDenseList ? 'text-[7.2pt] leading-[1.15]' : 'text-[8.5pt] leading-tight'
              }`}
            >
              {muzakkis.map((m, idx) => (
                <div key={m.id || idx} className="flex items-start min-w-0">
                  <span className="tabular-nums font-medium mr-1 shrink-0">{idx + 1}.</span>
                  <span className="wrap-break-word min-w-0">{m.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Rincian Pembayaran */}
          <div className="py-1.5 border-b border-black text-[9pt] space-y-0.5">
            <div className="flex justify-between">
              <span>Nominal Zakat</span>
              <span className="font-semibold tabular-nums">
                {transaction.zakatType === 'beras'
                  ? formatLiter(transaction.zakatRiceAmount)
                  : formatRupiah(transaction.zakatMoneyAmount)}
              </span>
            </div>
            {transaction.infaqAmount > 0 && (
              <div className="flex justify-between">
                <span>Infaq / Sedekah</span>
                <span className="font-medium tabular-nums">{formatRupiah(transaction.infaqAmount)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-[10pt] pt-1 border-t border-dashed border-neutral-400">
              <span>Total Dibayar</span>
              <span className="tabular-nums">
                {transaction.zakatType === 'beras'
                  ? transaction.infaqAmount > 0
                    ? `${formatLiter(transaction.zakatRiceAmount)} + ${formatRupiah(transaction.infaqAmount)}`
                    : formatLiter(transaction.zakatRiceAmount)
                  : formatRupiah(transaction.totalMoneyDue)}
              </span>
            </div>
            {transaction.totalMoneyDue > 0 && (
              <div className="flex justify-between text-[8.5pt] text-black">
                <span>
                  Uang Diterima:{' '}
                  <span className="tabular-nums font-medium">{formatRupiah(transaction.amountPaid)}</span>
                </span>
                <span>
                  Kembalian:{' '}
                  <span className="tabular-nums font-medium">{formatRupiah(transaction.changeAmount)}</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Footer & Tanda Tangan */}
        <div className="flex justify-between items-end pt-2.5 text-[8pt]">
          <div className="text-black space-y-0.5 max-w-[115mm]">
            <p className="font-medium text-black">Jazakumullahu Khairan Katsiran</p>
            <p className="text-[7.5pt] text-black italic leading-tight">
              Terima kasih atas keikhlasannya. Semoga ALLAH SWT. menerima zakat Anda, menyucikan harta, dan melimpahkan keberkahan bagi keluarga.
            </p>
            <p>
              Instagram: {ORGANIZATION.instagramMosque} &amp; {ORGANIZATION.instagramYouth}
            </p>
          </div>
          <div className="text-center min-w-[45mm]">
            <p className="text-black mb-24">Petugas Penerima,</p>
            <p className="font-bold border-t border-black pt-0.5 uppercase">{transaction.officerName}</p>
          </div>
        </div>
      </div>
    );
  }
);

ReceiptPrint.displayName = 'ReceiptPrint';
