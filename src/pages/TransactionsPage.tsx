import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  Search,
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  FileText,
  AlertCircle,
  Copy,
} from 'lucide-react';
import { api, Transaction } from '@/lib/api';
import {
  computePageSubtotals,
  formatDateTime,
  formatLiter,
  formatRupiah,
  sanitizeSpreadsheetCell,
} from '@/lib/utils';
import { ReportPrint } from '@/components/ReportPrint';
import { DEFAULT_HIJRI_YEAR, ZAKAT_BADGE } from '@shared/constants';
import { ZakatTag } from '@/components/ZakatTag';
import { useToast } from '@/components/MessageToast';
import { ModalDialog } from '@/components/ModalDialog';

export function TransactionsPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const initialQuery = searchParams.get('q') || '';
  const initialType = searchParams.get('type') || '';
  const initialPeriode = searchParams.get('periode') || '';
  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [zakatType, setZakatType] = useState(
    initialType === 'uang' || initialType === 'beras' || initialType === 'mal' ? initialType : ''
  );
  const [hijriYear, setHijriYear] = useState(initialPeriode);

  useEffect(() => {
    const q = searchParams.get('q');
    const type = searchParams.get('type');
    const periode = searchParams.get('periode');
    if (q !== null) {
      setSearch(q);
      setDebouncedSearch(q);
    }
    if (type === 'uang' || type === 'beras' || type === 'mal') {
      setZakatType(type);
    } else if (type === '') {
      setZakatType('');
    }
    if (periode !== null) {
      setHijriYear(periode);
    }
  }, [searchParams]);
  const [page, setPage] = useState(1);
  const reportPrintRef = useRef<HTMLDivElement>(null);
  const [pendingPrint, setPendingPrint] = useState(false);

  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [reportTransactions, setReportTransactions] = useState<Transaction[]>([]);
  const [loadingPdfData, setLoadingPdfData] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [ketuaPanitia, setKetuaPanitia] = useState('');
  const [ketuaIrmashid, setKetuaIrmashid] = useState('');
  const [ketuaDkm, setKetuaDkm] = useState('');
  const [extraCountInput, setExtraCountInput] = useState('');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);

  const handleExtraCountChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    setExtraCountInput(digits);
    const count = Math.min(10, parseInt(digits, 10) || 0);
    setExtraCategories((prev) => {
      const next = [...prev];
      if (next.length < count) {
        while (next.length < count) next.push('');
      } else {
        next.length = count;
      }
      return next;
    });
  };

  const PAGE_SIZE = 10;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
    setExportError(null);
  }, [debouncedSearch, zakatType, hijriYear]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['transactions', debouncedSearch, zakatType, hijriYear, page],
    queryFn: () =>
      api.getTransactions({
        search: debouncedSearch || undefined,
        zakatType: zakatType || undefined,
        hijriYear: hijriYear || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
  });

  const transactions = data?.transactions || [];
  const totalPages = data?.pagination.totalPages ?? 1;
  const currentPage = data?.pagination.page ?? 1;
  const paginatedTransactions = transactions;

  const handleDownloadExcel = async () => {
    if (transactions.length === 0 || exportingExcel) return;
    setExportError(null);
    setExportingExcel(true);
    try {
      const [XLSX, exportRes] = await Promise.all([
        import('xlsx'),
        api.getTransactions({
          search: debouncedSearch || undefined,
          zakatType: zakatType || undefined,
          hijriYear: hijriYear || undefined,
          all: true,
        }),
      ]);
      if (exportRes.truncated) {
        const limit = (exportRes.maxExportRows ?? 5000).toLocaleString('id-ID');
        setExportError(
          `Data melebihi batas ${limit} transaksi. Silakan isi filter Tahun Hijriah atau Jenis Zakat terlebih dahulu agar file Excel tidak terpotong.`
        );
        return;
      }
      const exportRows = exportRes.transactions;
      if (exportRows.length === 0) return;

      const rows = exportRows.map((tx, idx) => ({
        No: idx + 1,
        'No. Kwitansi': sanitizeSpreadsheetCell(tx.receiptNumber),
        'Periode Hijriah': sanitizeSpreadsheetCell(tx.hijriYear),
        'Jenis Zakat': sanitizeSpreadsheetCell(ZAKAT_BADGE[tx.zakatType]?.label || tx.zakatType),
        'Jumlah Jiwa': tx.muzakkiCount,
        'Nominal Zakat Uang (Rp)': tx.zakatType === 'beras' ? 0 : tx.zakatMoneyAmount,
        'Nominal Zakat Beras (Liter)': tx.zakatType === 'beras' ? tx.zakatRiceAmount : 0,
        'Infaq / Shodaqoh (Rp)': tx.infaqAmount,
        'Total Zakat & Infaq (Rp)': tx.totalMoneyDue,
        'Uang Diterima (Rp)': tx.amountPaid,
        'Kembalian (Rp)': tx.changeAmount,
        Petugas: sanitizeSpreadsheetCell(tx.officerName),
        'Waktu Transaksi': sanitizeSpreadsheetCell(formatDateTime(tx.createdAt)),
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Riwayat Transaksi');

      const parts = ['Riwayat-Transaksi-ZIS'];
      if (hijriYear.trim()) parts.push(hijriYear.trim().replace(/\s+/g, '-'));
      if (zakatType) parts.push(zakatType);
      if (debouncedSearch.trim()) parts.push('Filter');
      if (!hijriYear.trim() && !zakatType && !debouncedSearch.trim()) parts.push('Semua');
      const today = new Date().toISOString().slice(0, 10);
      const filename = `${parts.join('-')}-${today}.xlsx`;

      XLSX.writeFile(workbook, filename);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Gagal menyiapkan ekspor data.');
    } finally {
      setExportingExcel(false);
    }
  };

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const hijriYearLabel = hijriYear.trim() || settingsData?.setting?.hijriYear || DEFAULT_HIJRI_YEAR;

  const handleDownloadPdf = useReactToPrint({
    contentRef: reportPrintRef,
    documentTitle: `Laporan-ZIS-${new Date().toISOString().slice(0, 10)}`,
    pageStyle: '@page { size: A4 portrait; margin: 20mm; }',
  });

  useEffect(() => {
    if (!pendingPrint) return;
    setPendingPrint(false);
    handleDownloadPdf();
  }, [pendingPrint, handleDownloadPdf]);

  const handleConfirmPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportError(null);
    setLoadingPdfData(true);
    try {
      const exportRes = await api.getTransactions({
        search: debouncedSearch || undefined,
        zakatType: zakatType || undefined,
        hijriYear: hijriYear || undefined,
        all: true,
      });
      if (exportRes.truncated) {
        const limit = (exportRes.maxExportRows ?? 5000).toLocaleString('id-ID');
        setPdfModalOpen(false);
        setExportError(
          `Data melebihi batas ${limit} transaksi. Silakan isi filter Tahun Hijriah atau Jenis Zakat terlebih dahulu agar angka laporan PDF tidak terpotong.`
        );
        return;
      }
      setReportTransactions(exportRes.transactions);
      setPdfModalOpen(false);
      setPendingPrint(true);
    } catch (err) {
      setPdfModalOpen(false);
      setExportError(err instanceof Error ? err.message : 'Gagal menyiapkan ekspor data.');
    } finally {
      setLoadingPdfData(false);
    }
  };

  const {
    muzakkiSum: pageMuzakkiSum,
    moneyZakatSum: pageMoneyZakatSum,
    riceZakatSum: pageRiceZakatSum,
    infaqSum: pageInfaqSum,
  } = computePageSubtotals(paginatedTransactions);
  const totalCount = data?.pagination.total ?? transactions.length;
  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, (currentPage - 1) * PAGE_SIZE + paginatedTransactions.length);

  return (
    <div className="space-y-2.5">
      {/* Document Window Frame */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        {/* Window Title Bar */}
        <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between gap-2">
          <h1 className="text-[13px] font-semibold text-[#1B2620]">
            Riwayat &amp; Mutasi Transaksi Zakat
          </h1>
          <Link
            to="/transaksi/baru"
            className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[11.5px] font-semibold shrink-0"
          >
            <PlusCircle className="w-3 h-3" />
            <span>Catat Zakat Baru</span>
          </Link>
        </div>

        {/* Kriteria Seleksi & Parameter Laporan */}
        <div className="bg-[#E8ECE8] border-b border-[#B8C1BB] px-3 py-1 text-[11px] font-semibold text-[#1B2620]">
          Kriteria Seleksi &amp; Parameter Laporan
        </div>
        <div className="p-3 bg-[#F8FAF8] border-b border-[#B8C1BB] grid grid-cols-1 lg:grid-cols-[2fr_1fr_1fr] gap-x-4 gap-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] sm:items-center gap-1.5">
            <label htmlFor="filter-search" className="text-[11.5px] font-semibold text-[#1B2620]">
              Pencarian:
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#55625B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="filter-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="No. kwitansi atau nama muzakki..."
                className="w-full h-7 pl-7 pr-2 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] sm:items-center gap-1.5">
            <label htmlFor="filter-hijri" className="text-[11.5px] font-semibold text-[#1B2620]">
              Tahun Hijriah:
            </label>
            <select
              id="filter-hijri"
              value={hijriYear}
              onChange={(e) => setHijriYear(e.target.value)}
              className="w-full h-7 px-2 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] cursor-pointer"
            >
              <option value="">Semua Periode</option>
              {(settingsData?.history || []).map((item, idx) => (
                <option key={item.id} value={item.hijriYear}>
                  {item.hijriYear}
                  {idx === 0 ? ' (Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[100px_1fr] sm:items-center gap-1.5">
            <label htmlFor="filter-type" className="text-[11.5px] font-semibold text-[#1B2620]">
              Jenis Zakat:
            </label>
            <select
              id="filter-type"
              value={zakatType}
              onChange={(e) => setZakatType(e.target.value)}
              className="w-full h-7 px-2 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] cursor-pointer"
            >
              <option value="">Semua Jenis Zakat</option>
              <option value="uang">Zakat Fitrah Uang</option>
              <option value="beras">Zakat Fitrah Beras</option>
              <option value="mal">Zakat Mal</option>
            </select>
          </div>
        </div>

        {exportError && (
          <div className="mx-3 mt-2.5 px-3 py-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{exportError}</span>
          </div>
        )}

        {/* Matrix Toolbar */}
        <div className="min-h-10 px-3 py-1.5 border-b border-[#B8C1BB] bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[12.5px] font-semibold text-[#1B2620] tabular-nums">
              Daftar Transaksi ({totalCount})
            </h2>
            {totalCount > 0 && (
              <span className="text-[11px] text-[#55625B] tabular-nums">
                Baris {rangeStart}&ndash;{rangeEnd}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(search || hijriYear || zakatType) && (
              <span className="text-[11px] text-[#55625B] mr-1 hidden sm:inline">
                Ekspor mengikuti filter aktif
              </span>
            )}
            <button
              type="button"
              disabled={!search && !hijriYear && !zakatType}
              onClick={() => {
                setSearch('');
                setHijriYear('');
                setZakatType('');
              }}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[11.5px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filter</span>
            </button>
            <button
              type="button"
              disabled={transactions.length === 0 || exportingExcel}
              onClick={handleDownloadExcel}
              title={
                search || hijriYear || zakatType
                  ? 'Ekspor seluruh data sesuai filter aktif ke Excel (.xlsx)'
                  : 'Ekspor seluruh data transaksi ke Excel (.xlsx)'
              }
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[11.5px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Download className="w-3 h-3 text-[#187A40]" />
              <span>{exportingExcel ? 'Menyiapkan...' : 'Ekspor Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              disabled={transactions.length === 0}
              onClick={() => setPdfModalOpen(true)}
              title={
                search || hijriYear || zakatType
                  ? 'Cetak rekap PDF (A4) sesuai filter aktif'
                  : 'Cetak rekap PDF (A4) seluruh transaksi'
              }
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[11.5px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <FileText className="w-3 h-3 text-[#A8382F]" />
              <span>Rekap PDF (A4)</span>
            </button>
          </div>
        </div>

        {/* Full Matrix Grid */}
        <div className="relative">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#E6EAE6] border-b border-[#B8C1BB] h-8 text-[11.5px] font-semibold text-[#1B2620]">
                  <th className="w-9 px-2 text-right border-r border-[#D6DDD8]">#</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">No. Kwitansi</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Jenis Zakat</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Periode</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Jiwa</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Nominal Zakat</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Infaq</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Petugas</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Waktu</th>
                  <th className="px-2.5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="text-[12px] bg-white">
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b border-[#D6DDD8]">
                      {Array.from({ length: 10 }).map((__, j) => (
                        <td key={j} className="py-2 px-2.5">
                          <div className="h-3.5 bg-[#ECEFEC] animate-pulse" />
                        </td>
                      ))}
                    </tr>
                  ))
                ) : isError ? (
                  <tr>
                    <td colSpan={10} className="py-4 px-3">
                      <div className="p-2.5 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex flex-wrap items-center justify-between gap-2">
                        <span>Gagal memuat data transaksi.</span>
                        <button
                          type="button"
                          onClick={() => refetch()}
                          className="h-7 px-2.5 rounded-[2px] border border-[#DF9A9A] bg-white text-[#A80000] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          Coba Lagi
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-7 px-3 text-center text-[12px] text-[#55625B]">
                      Tidak ada transaksi tercatat untuk periode/filter ini.
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((tx, idx) => (
                    <tr
                      key={tx.id}
                      onClick={() => navigate(`/transaksi/${tx.id}`)}
                      className="group border-b border-[#D6DDD8] odd:bg-white even:bg-[#F7F9F7] hover:bg-[#EDF2EE] transition-colors cursor-pointer"
                    >
                      <td className="w-9 py-1.5 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            to={`/transaksi/${tx.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-[#0F5A36] hover:text-[#0B4227] hover:underline font-semibold tabular-nums"
                          >
                            <span>{tx.receiptNumber}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await navigator.clipboard.writeText(tx.receiptNumber);
                                showToast('No. kwitansi disalin');
                              } catch {
                                // Ignore clipboard failure
                              }
                            }}
                            title="Salin nomor kwitansi"
                            aria-label={`Salin nomor kwitansi ${tx.receiptNumber}`}
                            className="p-0.5 rounded-[2px] text-[#55625B] hover:text-[#107E3E] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">
                        <ZakatTag type={tx.zakatType} />
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-[#44514A] whitespace-nowrap tabular-nums">
                        {tx.hijriYear}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right text-[#1B2620] tabular-nums whitespace-nowrap">
                        {tx.muzakkiCount}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap tabular-nums font-semibold text-[#1B2620]">
                        {tx.zakatType === 'beras'
                          ? formatLiter(tx.zakatRiceAmount)
                          : formatRupiah(tx.zakatMoneyAmount)}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap tabular-nums text-[#44514A]">
                        {formatRupiah(tx.infaqAmount)}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-[#44514A] whitespace-nowrap">
                        {tx.officerName}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-[11px] text-[#55625B] whitespace-nowrap tabular-nums">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                        <Link
                          to={`/transaksi/${tx.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-0.5 text-[#0F5A36] hover:text-[#0B4227] hover:underline font-medium text-[12px]"
                        >
                          <span>Detail &amp; Cetak</span>
                          <ChevronRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {paginatedTransactions.length > 0 && (
                <tfoot>
                  <tr className="bg-[#EFF2EF] border-t border-[#B8C1BB] text-[11.5px] font-semibold text-[#1B2620] tabular-nums">
                    <td className="py-1.5 px-2 border-r border-[#D6DDD8] text-right">&Sigma;</td>
                    <td colSpan={3} className="py-1.5 px-2.5 border-r border-[#D6DDD8]">
                      Total Halaman Ini ({paginatedTransactions.length} transaksi)
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right">
                      {pageMuzakkiSum}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">
                      {pageMoneyZakatSum > 0 && pageRiceZakatSum > 0
                        ? `${formatRupiah(pageMoneyZakatSum)} + ${formatLiter(pageRiceZakatSum)}`
                        : pageRiceZakatSum > 0
                        ? formatLiter(pageRiceZakatSum)
                        : formatRupiah(pageMoneyZakatSum)}
                    </td>
                    <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">
                      {formatRupiah(pageInfaqSum)}
                    </td>
                    <td colSpan={3} className="py-1.5 px-2.5" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Pagination Footer */}
        <div className="h-9 px-3 bg-[#F2F4F2] border-t border-[#B8C1BB] flex items-center justify-between text-[11.5px] text-[#44514A]">
          <span className="tabular-nums">
            Halaman <strong className="font-semibold text-[#1B2620]">{currentPage}</strong> dari{' '}
            <strong className="font-semibold text-[#1B2620]">{totalPages}</strong>
          </span>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Input Nama Stakeholder untuk PDF */}
      <ModalDialog
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        title="Data Penandatangan Laporan PDF"
        busy={loadingPdfData}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConfirmPdf}>
          <div className="p-4 space-y-3">
            <div className="space-y-2">
              <p className="text-[12px] text-[#44514A]">
                Masukkan nama lengkap stakeholder yang akan dicetak pada bagian tanda tangan laporan.
              </p>
              <div className="p-2.5 rounded-[2px] bg-[#F8FAF8] border border-[#B8C1BB] text-[#44514A] text-[11px] leading-relaxed flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#107E3E]" />
                <span>
                  Perhatikan penulisan huruf besar/kecil pada nama dan gelar (mis. <strong>Drs. K.H. Abdullah, S.Pd.I., M.A.</strong>) karena akan dicetak apa adanya untuk tanda tangan dokumen resmi.
                </span>
              </div>
            </div>
            <div>
              <label htmlFor="pdf-ketua-panitia" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Ketua Panitia Zakat
              </label>
              <input
                id="pdf-ketua-panitia"
                type="text"
                required
                value={ketuaPanitia}
                onChange={(e) => setKetuaPanitia(e.target.value)}
                placeholder="Nama lengkap Ketua Panitia Zakat"
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
            <div>
              <label htmlFor="pdf-ketua-irmashid" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Ketua IRMASHID
              </label>
              <input
                id="pdf-ketua-irmashid"
                type="text"
                required
                value={ketuaIrmashid}
                onChange={(e) => setKetuaIrmashid(e.target.value)}
                placeholder="Nama lengkap Ketua IRMASHID"
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
            <div>
              <label htmlFor="pdf-ketua-dkm" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Ketua DKM
              </label>
              <input
                id="pdf-ketua-dkm"
                type="text"
                required
                value={ketuaDkm}
                onChange={(e) => setKetuaDkm(e.target.value)}
                placeholder="Nama lengkap Ketua DKM"
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>

            <div className="border-t border-[#D6DDD8] pt-3 space-y-2">
              <div>
                <label htmlFor="pdf-extra-count" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Kategori Penerimaan Tambahan (Opsional)
                </label>
                <input
                  id="pdf-extra-count"
                  type="text"
                  inputMode="numeric"
                  value={extraCountInput}
                  onChange={(e) => handleExtraCountChange(e.target.value)}
                  placeholder="Kosongkan atau ketik jumlah (mis: 1)"
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620] placeholder:text-[#55625B]"
                />
              </div>

              {extraCategories.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {extraCategories.map((cat, idx) => (
                    <input
                      key={idx}
                      type="text"
                      required
                      aria-label={`Nama kategori penerimaan ke-${idx + 1}`}
                      value={cat}
                      onChange={(e) => {
                        const next = [...extraCategories];
                        next[idx] = e.target.value.toUpperCase();
                        setExtraCategories(next);
                      }}
                      placeholder={`Nama kategori penerimaan ke-${idx + 1}`}
                      className="w-full h-7 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] uppercase placeholder:normal-case text-[#1B2620] placeholder:text-[#55625B]"
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
            <button
              type="button"
              disabled={loadingPdfData}
              onClick={() => setPdfModalOpen(false)}
              className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loadingPdfData}
              className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-60"
            >
              {loadingPdfData ? 'Menyiapkan...' : 'Cetak / Download PDF'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Hidden PDF Report Component */}
      <div className="hidden">
        <ReportPrint
          ref={reportPrintRef}
          transactions={reportTransactions.length > 0 ? reportTransactions : transactions}
          hijriYearLabel={hijriYearLabel}
          ketuaPanitia={ketuaPanitia}
          ketuaIrmashid={ketuaIrmashid}
          ketuaDkm={ketuaDkm}
          extraCategories={extraCategories.map((c) => c.trim()).filter(Boolean)}
        />
      </div>
    </div>
  );
}
