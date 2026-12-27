import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  MapPin,
  ExternalLink,
  RefreshCw,
  Info,
  Calendar,
  Activity,
  Link2,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { api } from '@/lib/api';
import { computePageSubtotals, formatHijriDate, formatLiter, formatPct, formatRupiah } from '@/lib/utils';
import { ORGANIZATION } from '@shared/constants';
import { ZakatTag } from '@/components/ZakatTag';
import { TotalSaldoInfoPopover } from '@/components/TotalSaldoInfoPopover';

function InstagramIcon({ className = 'w-3 h-3' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function formatDateOnly(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00+07:00`);
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function PublicDashboardPage() {
  const [searchParams] = useSearchParams();
  const periodeParam = searchParams.get('periode') || undefined;
  const isDemoMode = searchParams.get('mode') === 'demo';
  const isTouch =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const [page, setPage] = useState(1);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const [dualDate, setDualDate] = useState<{ gregorian: string; hijri: string } | null>(null);
  const PAGE_SIZE = 10;

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [periodeParam]);

  useEffect(() => {
    const updateDate = () => {
      const now = new Date();
      const gregorian = new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(now);

      const hijri = formatHijriDate(now, '18:02');
      setDualDate((prev) =>
        prev && prev.gregorian === gregorian && prev.hijri === hijri
          ? prev
          : { gregorian, hijri }
      );
    };
    updateDate();
    const timer = window.setInterval(updateDate, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const { data, isLoading, error, dataUpdatedAt, refetch, isFetching } = useQuery({
    queryKey: ['public-dashboard', periodeParam, isDemoMode, page],
    queryFn: async ({ signal }) => {
      if (isDemoMode) {
        const { demoStore } = await import('@/lib/demoStore');
        return demoStore.getDashboard({
          hijriYear: periodeParam,
          page,
          pageSize: PAGE_SIZE,
          publicView: true,
        });
      }
      return api.getPublicDashboard(
        {
          hijriYear: periodeParam,
          page,
          pageSize: PAGE_SIZE,
        },
        { signal }
      );
    },
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: 1,
    refetchInterval: isDemoMode ? false : 60000,
    refetchOnWindowFocus: !isDemoMode,
  });

  if (!data && isLoading) {
    return (
      <div className="min-h-screen bg-[#E2E6E3]">
        <div className="h-[38px] bg-[#0F3D2E] border-b-2 border-[#B89246]" />
        <div className="p-3 space-y-2.5">
          <div className="h-24 bg-white border border-[#9FA9A2] rounded-[2px] animate-pulse" />
          <div className="h-64 bg-white border border-[#9FA9A2] rounded-[2px] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#E2E6E3] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden text-center">
          <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center justify-center">
            <h1 className="text-[12.5px] font-semibold text-white">
              Ringkasan Penerimaan ZIS
            </h1>
          </div>
          <div className="p-4 space-y-3">
            <div className="p-2.5 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] font-semibold">
              {error
                ? 'Gagal memuat ringkasan penerimaan ZIS. Periksa koneksi jaringan Anda.'
                : 'Data ringkasan penerimaan ZIS tidak tersedia.'}
            </div>
            <button
              type="button"
              disabled={isFetching}
              onClick={() => refetch()}
              className="inline-flex items-center justify-center gap-1.5 w-full h-8 px-4 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{isFetching ? 'Memuat Ulang...' : 'Coba Lagi'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const updatedDateTimeLabel = dataUpdatedAt
    ? (() => {
        const d = new Date(dataUpdatedAt);
        const datePart = new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          timeZone: 'Asia/Jakarta',
        }).format(d);
        const timePart = new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        })
          .format(d)
          .replace(':', '.');
        return `${datePart}, ${timePart}`;
      })()
    : null;

  const handleCopyLink = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedLink(false);
        copiedTimerRef.current = null;
      }, 2500);
    } catch {
      setCopyError('Gagal menyalin tautan. Silakan salin dari bilah alamat.');
    }
  };

  const { summary, comparison, chart7Days, recentTransactions, activeHijriYear, pagination } = data;
  const totalPages = pagination.totalPages;
  const currentPage = pagination.page;
  const totalCount = pagination.total;
  const paginatedTransactions = recentTransactions;
  const rangeStart = totalCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, (currentPage - 1) * PAGE_SIZE + paginatedTransactions.length);
  const totalSaldoRupiah = summary.uangTotal + summary.malTotal + summary.infaqTotal;
  const totalJiwa = summary.uangMuzakki + summary.berasMuzakki + (summary.malMuzakki ?? 0);
  const isChartEmpty = chart7Days.every((d) => d.uang === 0 && d.mal === 0 && d.infaq === 0);

  const uangPct = totalSaldoRupiah > 0 ? (summary.uangTotal / totalSaldoRupiah) * 100 : 0;
  const malPct = totalSaldoRupiah > 0 ? (summary.malTotal / totalSaldoRupiah) * 100 : 0;
  const infaqPct = totalSaldoRupiah > 0 ? (summary.infaqTotal / totalSaldoRupiah) * 100 : 0;

  const prevComparison = comparison && comparison.previousTotalMoney > 0 ? comparison : null;
  const diffNominal = prevComparison ? totalSaldoRupiah - prevComparison.previousTotalMoney : 0;
  const activeYearMatch = activeHijriYear.match(/^(\d{4})\b/);
  const fallbackPrevYear = activeYearMatch ? `${Number(activeYearMatch[1]) - 1} H` : null;

  const {
    muzakkiSum: pageMuzakkiSum,
    moneyZakatSum: pageMoneyZakatSum,
    riceZakatSum: pageRiceZakatSum,
    infaqSum: pageInfaqSum,
  } = computePageSubtotals(paginatedTransactions);

  const secondaryKpis = [
    {
      title: 'Zakat Fitrah Uang',
      value: formatRupiah(summary.uangTotal),
      sub: `${summary.uangMuzakki} Jiwa`,
      barColor: 'bg-[#107E3E]',
    },
    {
      title: 'Zakat Fitrah Beras',
      value: formatLiter(summary.berasTotal),
      sub: `${summary.berasMuzakki} Jiwa`,
      barColor: 'bg-[#2B5C7F]',
    },
    {
      title: 'Zakat Mal',
      value: formatRupiah(summary.malTotal),
      sub: `${summary.malMuzakki ?? 0} Jiwa`,
      barColor: 'bg-[#9A5B13]',
    },
    {
      title: 'Total Infaq',
      value: formatRupiah(summary.infaqTotal),
      sub: `Periode ${activeHijriYear}`,
      barColor: 'bg-[#55625B]',
    },
  ];

  return (
    <div className="min-h-screen bg-[#E2E6E3] text-[#1B2620] flex flex-col">
      {/* Global Shell Bar */}
      <header className="sticky top-0 z-40 print:hidden">
        <div className="bg-[#0F3D2E] border-b-2 border-[#B89246] text-white px-3 py-2">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center md:items-start gap-2.5 min-w-0">
              <img
                src={ORGANIZATION.logoPath}
                alt={ORGANIZATION.logoAlt}
                className="w-8 h-8 sm:w-9 sm:h-9 object-contain brightness-0 invert shrink-0"
              />
              <div className="min-w-0">
                <h1 className="text-[14px] sm:text-[15px] font-semibold text-white leading-tight truncate">
                  Dashboard Penerimaan ZIS
                </h1>
                <p className="text-[11.5px] text-white/80 mt-0.5 truncate">
                  {ORGANIZATION.name}
                </p>
                <div className="hidden md:flex mt-1.5 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/85">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3 h-3 text-white/75 shrink-0" />
                    <span>
                      Periode <strong className="font-semibold text-white">{activeHijriYear}</strong>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="w-3 h-3 text-[#88DFAA] shrink-0" />
                    <span className="font-medium text-white">Laporan Publik Realtime</span>
                  </span>
                </div>
              </div>
            </div>

            <span className="md:hidden inline-flex items-center px-2 py-0.5 rounded-[2px] border border-white/25 bg-white/10 text-white text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0">
              {activeHijriYear}
            </span>

            <div className="hidden md:flex flex-col items-end gap-1 shrink-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] border border-white/25 bg-white/10 text-white/95 text-[11px] font-medium whitespace-nowrap">
                Laporan Publik &middot; Hanya Baca
              </span>
              {dualDate && (
                <span className="text-[11px] text-white/80 tabular-nums whitespace-nowrap">
                  {dualDate.gregorian} &middot; {dualDate.hijri}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      {isDemoMode && (
        <div
          role="status"
          className="bg-[#FBE39E] border-b border-[#C49420] text-[#4A3200] text-[11.5px] min-h-7 py-1.5 px-3 flex items-start sm:items-center gap-2 font-semibold print:hidden"
        >
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
          <span className="leading-snug">
            MODE DEMO AKTIF &mdash; Data simulasi terpisah. Perubahan tidak memengaruhi data asli masjid.
          </span>
        </div>
      )}

      <main className="flex-1 w-full p-2.5 sm:p-3 space-y-2.5">
        {error && (
          <div
            role="status"
            className="bg-[#FFF8E6] border border-[#DFB968] rounded-[2px] px-3 py-2 text-[11.5px] text-[#5C3D00] flex flex-wrap items-center justify-between gap-2 print:hidden"
          >
            <span>Gagal memperbarui data terbaru &mdash; menampilkan data terakhir.</span>
            <button
              type="button"
              disabled={isFetching}
              onClick={() => refetch()}
              className="font-semibold text-[#0F5A36] hover:underline disabled:opacity-50 cursor-pointer"
            >
              {isFetching ? 'Memperbarui...' : 'Coba lagi'}
            </button>
          </div>
        )}

        {/* Header + 5-Column KPI Facet Strip */}
        <div className="bg-white border border-[#9FA9A2] rounded-[2px]">
          <div className="bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 py-2 sm:py-1.5 rounded-t-[1px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              {dualDate && (
                <p className="md:hidden text-[11px] font-medium text-[#1B2620] tabular-nums">
                  {dualDate.gregorian} &middot; {dualDate.hijri}
                </p>
              )}
              <p className="text-[11px] text-[#44514A] tabular-nums">
                {updatedDateTimeLabel ? `Diperbarui ${updatedDateTimeLabel} WIB` : 'Memuat data terbaru...'}
              </p>
              {copyError && (
                <p className="text-[11px] text-[#A80000] mt-0.5">{copyError}</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:w-auto sm:items-center sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[12px] font-semibold text-[#1B2620] cursor-pointer shrink-0"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#107E3E]" />
                    <span className="text-[#107E3E]">Tautan Disalin</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#44514A]" />
                    <span>Salin Tautan</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={isFetching}
                onClick={() => refetch()}
                className="inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[12px] font-semibold text-[#1B2620] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#44514A] ${isFetching ? 'animate-spin' : ''}`} />
                <span>{isFetching ? 'Memperbarui...' : 'Perbarui Data'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-[#CFD6D1] bg-white">
            <div className="col-span-2 lg:col-span-1 flex flex-col border-t-2 border-t-[#0F3D2E] bg-[#F4F7F5]">
              <div className="bg-[#EBF0EC] px-3 py-1 border-b border-[#E2E6E2] text-[10.5px] uppercase font-semibold tracking-wide text-[#44514A] flex justify-between items-center">
                <div className="inline-flex items-center gap-1 min-w-0">
                  <span>Total Saldo Masuk</span>
                  <TotalSaldoInfoPopover
                    uangTotal={summary.uangTotal}
                    malTotal={summary.malTotal}
                    infaqTotal={summary.infaqTotal}
                    totalSaldoRupiah={totalSaldoRupiah}
                    activeHijriYear={activeHijriYear}
                  />
                </div>
                <span aria-hidden="true" className="w-2.5 h-[2px] bg-[#24312A] shrink-0" />
              </div>
              <div className="px-3 py-2.5 flex-1 flex flex-row items-center justify-between gap-2 lg:flex-col lg:items-stretch lg:justify-between lg:gap-1">
                <div className="text-[21px] font-semibold text-[#18241E] tabular-nums leading-tight break-words min-w-0">
                  {formatRupiah(totalSaldoRupiah)}
                </div>
                {prevComparison && prevComparison.diffPercent !== null ? (
                  <div className="flex flex-col items-end lg:flex-row lg:items-baseline lg:gap-1 text-[11px] tabular-nums shrink-0 text-right lg:text-left">
                    <span
                      className={
                        prevComparison.diffPercent > 0
                          ? 'text-[#107E3E] font-semibold'
                          : prevComparison.diffPercent < 0
                          ? 'text-[#A80000] font-semibold'
                          : 'text-[#55625B] font-semibold'
                      }
                    >
                      {prevComparison.diffPercent > 0 ? '▲ +' : prevComparison.diffPercent < 0 ? '▼ ' : ''}
                      {prevComparison.diffPercent.toFixed(1).replace('.', ',')}%
                    </span>
                    <span className="text-[#55625B]">vs {prevComparison.previousHijriYear}</span>
                  </div>
                ) : (
                  <div className="text-[11px] text-[#55625B] shrink-0 text-right lg:text-left">
                    {fallbackPrevYear ? `Belum ada data ${fallbackPrevYear}` : 'Belum ada data pembanding'}
                  </div>
                )}
              </div>
            </div>

            {secondaryKpis.map((kpi) => (
              <div key={kpi.title} className="flex flex-col">
                <div className="bg-[#F2F5F2] px-3 py-1 border-b border-[#E2E6E2] text-[10.5px] uppercase font-semibold tracking-wide text-[#44514A] flex justify-between items-center">
                  <span>{kpi.title}</span>
                  <span aria-hidden="true" className={`w-2.5 h-[2px] ${kpi.barColor}`} />
                </div>
                <div className="px-3 py-2.5 flex-1 flex flex-col justify-between gap-1">
                  <div className="text-[20px] font-semibold text-[#18241E] tabular-nums leading-tight break-words">
                    {kpi.value}
                  </div>
                  {kpi.sub && <div className="text-[11px] text-[#55625B] tabular-nums">{kpi.sub}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Analytical Split (8/4) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
          <div className="lg:col-span-8 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden flex flex-col">
            <div className="min-h-8 py-1.5 sm:py-0 sm:h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
                <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
                  Tren Penerimaan 7 Hari Terakhir
                </h2>
                <span className="text-[11px] text-[#55625B]">(Satuan: Rupiah)</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#1B2620] shrink-0">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#107E3E] shrink-0" />
                  Zakat Uang
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#9A5B13] shrink-0" />
                  Zakat Mal
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 bg-[#5B6861] shrink-0" />
                  Infaq
                </span>
              </div>
            </div>

            <div className="p-3 flex-1 flex flex-col justify-center">
              {isChartEmpty ? (
                <div className="py-10 text-center">
                  <p className="text-[12px] text-[#55625B]">
                    Tidak ada pergerakan penerimaan pada periode {activeHijriYear}.
                  </p>
                </div>
              ) : (
                <>
                  <div className="h-52 sm:h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart7Days} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="2 2" stroke="#E4E8E4" />
                      <XAxis
                        dataKey="label"
                        interval={0}
                        tick={{ fontSize: 10, fill: '#44514A' }}
                        axisLine={{ stroke: '#B8C1BB' }}
                        tickLine={false}
                      />
                      <YAxis
                        width={42}
                        tick={{ fontSize: 10, fill: '#44514A' }}
                        axisLine={{ stroke: '#B8C1BB' }}
                        tickLine={false}
                        tickFormatter={(v) => {
                          const num = Number(v);
                          if (num >= 1_000_000) {
                            const jt = num / 1_000_000;
                            return `${Number.isInteger(jt) ? jt : jt.toFixed(1).replace('.', ',')}jt`;
                          }
                          if (num >= 1_000) return `${Math.round(num / 1_000)}rb`;
                          return String(num);
                        }}
                      />
                      <Tooltip
                        trigger={isTouch ? 'click' : 'hover'}
                        cursor={{ fill: 'rgba(16, 126, 62, 0.06)' }}
                            formatter={(value) => formatRupiah(Number(value ?? 0))}
                            itemSorter={(item) => {
                              const order: Record<string, number> = { uang: 0, mal: 1, infaq: 2 };
                              return order[String(item.dataKey)] ?? 99;
                            }}
                            contentStyle={{
                              backgroundColor: '#FFFFFF',
                              borderColor: '#8E9992',
                              borderRadius: '2px',
                              boxShadow: '0 2px 6px rgba(0, 0, 0, 0.1)',
                              fontSize: '12px',
                            }}
                          />
                          <Bar dataKey="uang" name="Zakat Uang" fill="#107E3E" minPointSize={(v) => (Number(v ?? 0) > 0 ? 4 : 0)} radius={[0, 0, 0, 0]} />
                          <Bar dataKey="mal" name="Zakat Mal" fill="#9A5B13" minPointSize={(v) => (Number(v ?? 0) > 0 ? 4 : 0)} radius={[0, 0, 0, 0]} />
                          <Bar dataKey="infaq" name="Infaq" fill="#5B6861" minPointSize={(v) => (Number(v ?? 0) > 0 ? 4 : 0)} radius={[0, 0, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <p className="mt-2 text-[11px] text-[#55625B] leading-snug">
                      Ketuk atau arahkan kursor ke batang grafik pada salah satu tanggal untuk melihat rincian nominal per kategori.
                    </p>
                  </>
              )}
            </div>
          </div>

          {/* Komposisi & Rasio Periode */}
          <div className="lg:col-span-4 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden flex flex-col">
            <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
                Komposisi &amp; Rasio Periode
              </h2>
              <span className="text-[11px] text-[#55625B] tabular-nums">{activeHijriYear}</span>
            </div>

            <div className="p-3 space-y-3 flex-1 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div>
                  <div className="text-[11px] font-semibold text-[#44514A] mb-1">
                    Alokasi Saldo Rupiah
                  </div>
                  <div className="h-4 rounded-[2px] border border-[#B8C1BB] overflow-hidden flex bg-[#ECEFEC]">
                    {totalSaldoRupiah > 0 && (
                      <>
                        {uangPct > 0 && (
                          <div
                            style={{ width: `${uangPct}%` }}
                            className="bg-[#107E3E] h-full"
                            title={`Zakat Fitrah Uang: ${formatRupiah(summary.uangTotal)} (${formatPct(summary.uangTotal, totalSaldoRupiah)})`}
                          />
                        )}
                        {malPct > 0 && (
                          <div
                            style={{ width: `${malPct}%` }}
                            className="bg-[#9A5B13] h-full"
                            title={`Zakat Mal: ${formatRupiah(summary.malTotal)} (${formatPct(summary.malTotal, totalSaldoRupiah)})`}
                          />
                        )}
                        {infaqPct > 0 && (
                          <div
                            style={{ width: `${infaqPct}%` }}
                            className="bg-[#5B6861] h-full"
                            title={`Total Infaq: ${formatRupiah(summary.infaqTotal)} (${formatPct(summary.infaqTotal, totalSaldoRupiah)})`}
                          />
                        )}
                      </>
                    )}
                  </div>
                </div>

                <table className="w-full border-collapse border border-[#D6DDD8] text-[11.5px]">
                  <thead>
                    <tr className="bg-[#F2F5F2] border-b border-[#B8C1BB] text-[#1B2620] font-semibold">
                      <th className="py-1 px-2 text-left border-r border-[#D6DDD8]">Kategori</th>
                      <th className="py-1 px-2 text-right border-r border-[#D6DDD8]">Nominal</th>
                      <th className="py-1 px-2 text-right">Porsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D6DDD8] tabular-nums">
                    <tr>
                      <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#0C6631] font-medium">Zakat Fitrah Uang</td>
                      <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">{formatRupiah(summary.uangTotal)}</td>
                      <td className="py-1 px-2 text-right text-[#44514A]">{formatPct(summary.uangTotal, totalSaldoRupiah)}</td>
                    </tr>
                    <tr className="bg-[#F7F9F7]">
                      <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#7D470C] font-medium">Zakat Mal</td>
                      <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">{formatRupiah(summary.malTotal)}</td>
                      <td className="py-1 px-2 text-right text-[#44514A]">{formatPct(summary.malTotal, totalSaldoRupiah)}</td>
                    </tr>
                    <tr>
                      <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#55625B] font-medium">Total Infaq</td>
                      <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">{formatRupiah(summary.infaqTotal)}</td>
                      <td className="py-1 px-2 text-right text-[#44514A]">{formatPct(summary.infaqTotal, totalSaldoRupiah)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#EFF2EF] border-t border-[#B8C1BB] font-semibold tabular-nums text-[#1B2620]">
                      <td className="py-1 px-2 border-r border-[#D6DDD8]">Total Saldo</td>
                      <td className="py-1 px-2 text-right border-r border-[#D6DDD8]">{formatRupiah(totalSaldoRupiah)}</td>
                      <td className="py-1 px-2 text-right">{totalSaldoRupiah > 0 ? '100,0%' : '0,0%'}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="border-t border-[#D6DDD8] pt-2.5 space-y-1 text-[11.5px]">
                <div className="font-semibold text-[#44514A] text-[10.5px] uppercase tracking-wide">
                  Indikator Operasional Periode
                </div>
                <div className="flex justify-between">
                  <span className="text-[#55625B]">Total Jiwa (Fitrah + Mal)</span>
                  <span className="font-semibold text-[#1B2620] tabular-nums">{totalJiwa} Jiwa</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#55625B]">Saldo Periode Lalu</span>
                  <span className={`tabular-nums ${prevComparison ? 'font-semibold text-[#1B2620]' : 'text-[#55625B]'}`}>
                    {prevComparison ? formatRupiah(prevComparison.previousTotalMoney) : 'Belum ada data'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#55625B]">Selisih Nominal</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      !prevComparison
                        ? 'text-[#55625B]'
                        : diffNominal > 0
                        ? 'text-[#107E3E]'
                        : diffNominal < 0
                        ? 'text-[#A80000]'
                        : 'text-[#1B2620]'
                    }`}
                  >
                    {!prevComparison
                      ? '—'
                      : `${diffNominal > 0 ? '+' : diffNominal < 0 ? '-' : ''}${formatRupiah(Math.abs(diffNominal))}`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Tabel Transaksi Terbaru (Hanya Baca) */}
        <div className="bg-white border border-[#9FA9A2] rounded-[2px] w-full overflow-hidden">
          <div className="bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 py-1.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
                Transaksi Terbaru
              </h2>
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#EFF2EF] border border-[#CFD5D1] text-[11px] font-medium text-[#44514A] tabular-nums">
                {totalCount > 0 ? `Baris ${rangeStart}\u2013${rangeEnd} dari ${totalCount}` : 'Menampilkan 0 baris'}
              </span>
            </div>
            <div className="flex flex-col sm:items-end">
              <p className="text-[11px] text-[#44514A]">
                Untuk privasi muzakki, nomor kwitansi disensor (<span className="font-semibold text-[#1B2620] tabular-nums">ZKT-1447-****</span>) dan nama tidak ditampilkan.
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-[#0F5A36] md:hidden">
                Geser tabel ke samping &rarr;
              </p>
            </div>
          </div>

          <div className="relative">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#E6EAE6] border-b border-[#B8C1BB] h-8 text-[11.5px] font-semibold text-[#1B2620]">
                    <th className="hidden sm:table-cell w-10 px-2 text-right border-r border-[#D6DDD8]">#</th>
                    <th className="sm:w-[155px] px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">No. Kwitansi</th>
                    <th className="sm:w-[140px] px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Jenis Zakat</th>
                    <th className="hidden sm:table-cell w-[90px] px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Periode</th>
                    <th className="w-[72px] px-2.5 border-r border-[#D6DDD8] text-center whitespace-nowrap">Jiwa</th>
                    <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Nominal Zakat</th>
                    <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Infaq</th>
                    <th className="px-2.5 text-right whitespace-nowrap">Tanggal</th>
                  </tr>
                </thead>
                <tbody className="text-[12px] bg-white">
                  {paginatedTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-7 px-3 text-center text-[12px] text-[#55625B]">
                        Tidak ada transaksi tercatat untuk periode ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map((tx, idx) => (
                      <tr key={tx.rowKey} className="border-b border-[#D6DDD8] odd:bg-white even:bg-[#F7F9F7] hover:bg-[#EDF2EE] transition-colors">
                        <td className="hidden sm:table-cell w-10 py-1.5 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                          {(currentPage - 1) * PAGE_SIZE + idx + 1}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] font-semibold text-[#1B2620] whitespace-nowrap tabular-nums">
                          {tx.receiptNumber}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">
                          <ZakatTag type={tx.zakatType} />
                        </td>
                        <td className="hidden sm:table-cell py-1.5 px-2.5 border-r border-[#D6DDD8] text-[#44514A] whitespace-nowrap tabular-nums">{tx.hijriYear}</td>
                        <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-center text-[#1B2620] whitespace-nowrap tabular-nums">{tx.muzakkiCount}</td>
                        <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap tabular-nums font-semibold text-[#1B2620]">
                          {tx.zakatType === 'beras'
                            ? formatLiter(tx.zakatRiceAmount)
                            : formatRupiah(tx.zakatMoneyAmount)}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap tabular-nums text-[#44514A]">
                          {formatRupiah(tx.infaqAmount)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-[11px] text-[#55625B] whitespace-nowrap tabular-nums">
                          {formatDateOnly(tx.createdDate)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {paginatedTransactions.length > 0 && (
                  <tfoot>
                    <tr className="bg-[#EFF2EF] border-t border-[#B8C1BB] text-[11.5px] font-semibold text-[#1B2620] tabular-nums">
                      <td className="hidden sm:table-cell py-1.5 px-2 border-r border-[#D6DDD8] text-right">&Sigma;</td>
                      <td colSpan={2} className="py-1.5 px-2.5 border-r border-[#D6DDD8]">
                        Total Halaman Ini ({paginatedTransactions.length} transaksi)
                      </td>
                      <td className="hidden sm:table-cell py-1.5 px-2.5 border-r border-[#D6DDD8]" />
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-center">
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
                      <td className="py-1.5 px-2.5" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white/95 to-transparent md:hidden"
            />
          </div>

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

        {/* Ucapan Terima Kasih & Do'a */}
        <div className="bg-white border border-[#9FA9A2] rounded-[2px] px-5 py-4 text-center">
          <p
            dir="rtl"
            lang="ar"
            className="text-base sm:text-lg text-[#107E3E] font-semibold leading-loose mb-1"
          >
            جَزَاكُمُ اللَّهُ خَيْرًا كَثِيرًا
          </p>
          <p className="text-[13px] font-semibold text-[#1B2620]">
            Jazakumullahu Khairan Katsiran
          </p>
          <p className="max-w-xl mx-auto text-[12px] text-[#44514A] italic leading-relaxed mt-1">
            Terima kasih atas keikhlasannya. Semoga Allah Swt. menerima zakat Anda, menyucikan harta, dan melimpahkan keberkahan bagi keluarga.
          </p>
          <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#55625B] mt-2.5">
            {ORGANIZATION.committeeTitle} &middot; {ORGANIZATION.name}
          </p>
        </div>
      </main>

      <footer className="border-t border-[#B8C1BB] bg-[#E6EAE6] py-3.5 px-4 print:hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] text-[11px] text-[#1B2620]">
          {/* Kolom 1 Baris 1: Identitas Masjid */}
          <div className="min-w-0 space-y-1.5 lg:col-start-1 lg:row-start-1 lg:pb-3.5 lg:pr-8">
            <p className="text-[11px] font-medium leading-snug text-[#44514A]">
              Laporan Transparansi Penerimaan Zakat, Infaq &amp; Shodaqoh
            </p>
            <div>
              <a
                href={ORGANIZATION.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-start gap-1.5 font-semibold text-[#1B2620] hover:text-[#0F5A36] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#107E3E] shrink-0 mt-0.5" />
                <span className="leading-snug">
                  {ORGANIZATION.name}{' '}
                  <ExternalLink className="w-2.5 h-2.5 inline-block align-baseline ml-0.5 shrink-0" />
                </span>
              </a>
              <p className="mt-1 pl-5 text-[10.5px] leading-relaxed text-[#55625B] max-w-lg">
                {ORGANIZATION.address}
              </p>
            </div>
          </div>

          {/* Kolom 2 Baris 1: Tautan Instagram Vertikal */}
          <div className="min-w-0 mt-3 lg:mt-0 lg:col-start-2 lg:row-start-1 lg:pb-3.5 flex flex-col items-start gap-1.5 lg:justify-end">
            <a
              href={ORGANIZATION.instagramMosqueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12px] text-[#44514A] hover:text-[#0F5A36] hover:underline underline-offset-2 transition-colors rounded-[2px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0F5A36]"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-[#0F5A36] shrink-0" />
              <span>{ORGANIZATION.instagramMosque}</span>
            </a>
            <a
              href={ORGANIZATION.instagramYouthUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[12px] text-[#44514A] hover:text-[#0F5A36] hover:underline underline-offset-2 transition-colors rounded-[2px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0F5A36]"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-[#0F5A36] shrink-0" />
              <span>{ORGANIZATION.instagramYouth}</span>
            </a>
          </div>

          {/* Kolom 1 Baris 2: Hak Cipta */}
          <div className="mt-4 pt-3 border-t border-[#CFD5D1] lg:mt-0 lg:col-start-1 lg:row-start-2 lg:pr-8 text-center lg:text-left text-[10.5px] sm:text-[11px] leading-relaxed text-[#55625B]">
            <p>&copy; {new Date().getFullYear()} | Panitia ZIS {ORGANIZATION.name}</p>
          </div>

          {/* Kolom 2 Baris 2: Kredit Pengembang */}
          <div className="pt-1 lg:pt-3 lg:border-t lg:border-[#CFD5D1] lg:col-start-2 lg:row-start-2 text-center lg:text-left text-[10.5px] sm:text-[11px] leading-relaxed text-[#55625B]">
            <p>
              Dikembangkan oleh <br className="sm:hidden" />
              {ORGANIZATION.youthOrg}
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
