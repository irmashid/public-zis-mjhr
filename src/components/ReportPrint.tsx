import React from 'react';
import { Transaction } from '@/lib/api';
import { formatLiter, formatRupiah } from '@/lib/utils';
import { ORGANIZATION } from '@shared/constants';

interface ReportPrintProps {
  transactions: Transaction[];
  hijriYearLabel: string;
  ketuaPanitia: string;
  ketuaIrmashid: string;
  ketuaDkm: string;
  extraCategories?: string[];
}

export const ReportPrint = React.forwardRef<HTMLDivElement, ReportPrintProps>(
  ({ transactions, hijriYearLabel, ketuaPanitia, ketuaIrmashid, ketuaDkm, extraCategories = [] }, ref) => {
    let uangTotal = 0;
    let berasTotal = 0;
    let malTotal = 0;
    let infaqTotal = 0;

    for (const tx of transactions) {
      if (tx.zakatType === 'uang') {
        uangTotal += tx.zakatMoneyAmount;
      } else if (tx.zakatType === 'beras') {
        berasTotal += tx.zakatRiceAmount;
      } else if (tx.zakatType === 'mal') {
        malTotal += tx.zakatMoneyAmount;
      }
      infaqTotal += tx.infaqAmount;
    }

    const todayFormatted = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta',
    }).format(new Date());

    return (
      <div
        ref={ref}
        className="w-full bg-white text-black p-6 font-sans text-[10.5pt] leading-snug"
      >
        {/* Kop Laporan */}
        <div className="flex items-center gap-4 pb-3 border-b-2 border-black">
          <img
            src={ORGANIZATION.logoPath}
            alt={ORGANIZATION.logoAlt}
            className="w-16 h-16 object-contain shrink-0"
          />
          <div className="flex-1 text-center">
            <h1 className="text-[12pt] font-bold uppercase tracking-wide leading-tight">
              {ORGANIZATION.committeeTitle}
            </h1>
            <h2 className="text-[12pt] font-semibold leading-tight">
              {ORGANIZATION.name}
            </h2>
            <p className="text-[8.5pt] mt-0.5 text-black">
              {ORGANIZATION.address}
            </p>
            <p className="text-[8.5pt] text-black">
              Instagram: {ORGANIZATION.instagramYouth}
            </p>
          </div>
        </div>

        {/* Judul Laporan */}
        <div className="text-center py-5 space-y-0.5">
          <h3 className="text-[11pt] font-bold uppercase">
            Laporan Penerimaan &amp; Pendistribusian Zakat Fitrah
          </h3>
          <p className="text-[11pt] font-bold uppercase">
            Masjid Jami&apos; Hidayaturrahmah
          </p>
          <p className="text-[11pt] font-bold uppercase">
            Romadhoon {hijriYearLabel}
          </p>
        </div>

        {/* Tabel Ringkasan */}
        <table className="w-full border-collapse border border-black text-[9.5pt]">
          <thead>
            <tr>
              <th className="border border-black py-2 px-3 text-center font-bold uppercase">
                Kategori
              </th>
              <th className="border border-black py-2 px-3 text-center font-bold uppercase">
                Keterangan
              </th>
              <th className="border border-black py-2 px-3 text-center font-bold uppercase">
                Penerimaan
              </th>
              <th className="border border-black py-2 px-3 text-center font-bold uppercase w-[34mm]">
                Penyaluran
              </th>
              <th className="border border-black py-2 px-3 text-center font-bold uppercase w-[34mm]">
                Jumlah Akhir
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-black py-2 px-3 align-middle uppercase" rowSpan={2}>
                Zakat Fitrah
              </td>
              <td className="border border-black py-2 px-3 uppercase">Zakat Uang</td>
              <td className="border border-black py-2 px-3 text-right tabular-nums">
                {formatRupiah(uangTotal)}
              </td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
            </tr>
            <tr>
              <td className="border border-black py-2 px-3 uppercase">Zakat Beras</td>
              <td className="border border-black py-2 px-3 text-right tabular-nums">
                {formatLiter(berasTotal)}
              </td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
            </tr>
            <tr>
              <td className="border border-black py-2 px-3 uppercase">Zakat Mal</td>
              <td className="border border-black py-2 px-3">-</td>
              <td className="border border-black py-2 px-3 text-right tabular-nums">
                {formatRupiah(malTotal)}
              </td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
            </tr>
            <tr>
              <td className="border border-black py-2 px-3 uppercase">Infaq</td>
              <td className="border border-black py-2 px-3">-</td>
              <td className="border border-black py-2 px-3 text-right tabular-nums">
                {formatRupiah(infaqTotal)}
              </td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
              <td className="border border-black py-2 px-3">&nbsp;</td>
            </tr>
            {extraCategories.map((cat, idx) => (
              <tr key={idx}>
                <td className="border border-black py-2 px-3 uppercase">{cat}</td>
                <td className="border border-black py-2 px-3">&nbsp;</td>
                <td className="border border-black py-2 px-3">&nbsp;</td>
                <td className="border border-black py-2 px-3">&nbsp;</td>
                <td className="border border-black py-2 px-3">&nbsp;</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Tanggal & Hormat Kami */}
        <div className="text-center pt-8 pb-6 space-y-2 text-[10pt]">
          <p>Jakarta, {todayFormatted}</p>
          <p>Hormat kami,</p>
        </div>

        {/* Tanda Tangan Ketua Panitia & Ketua IRMASHID */}
        <div className="grid grid-cols-2 gap-8 text-center text-[10pt] pt-2">
          <div>
            <p>Ketua Panitia Zakat</p>
            <p>Masjid Jami&apos; Hidayaturrahmah</p>
            <p className="mt-20 font-bold underline">{ketuaPanitia}</p>
          </div>
          <div>
            <p>Ketua</p>
            <p>IRMASHID</p>
            <p className="mt-20 font-bold underline">{ketuaIrmashid}</p>
          </div>
        </div>

        {/* Tanda Tangan Ketua DKM */}
        <div className="text-center text-[10pt] pt-10">
          <p>Mengetahui,</p>
          <p>Ketua DKM</p>
          <p>Masjid Jami&apos; Hidayaturrahmah</p>
          <p className="mt-20 font-bold underline">{ketuaDkm}</p>
        </div>
      </div>
    );
  }
);

ReportPrint.displayName = 'ReportPrint';
