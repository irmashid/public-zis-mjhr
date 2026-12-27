import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import {
  PlusCircle,
  ChevronLeft,
  ChevronRight,
  Share2,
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
import { api, isDemoModeActive } from '@/lib/api';
import { computePageSubtotals, formatDateTime, formatLiter, formatPct, formatRupiah } from '@/lib/utils';
import { ORGANIZATION } from '@shared/constants';
import { ZakatTag } from '@/components/ZakatTag';
import { useToast } from '@/components/MessageToast';
import { TotalSaldoInfoPopover } from '@/components/TotalSaldoInfoPopover';

const isTouch =
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0);

export function DashboardPage() {
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [page, setPage] = useState(1);
  const [copiedShare, setCopiedShare] = useState(false);
  const copiedShareTimerRef = useRef<number | null>(null);
  const PAGE_SIZE = 6;
  const navigate = useNavigate();
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      if (copiedShareTimerRef.current !== null) {
        window.clearTimeout(copiedShareTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [selectedYear]);

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard', selectedYear, page],
    queryFn: () =>
      api.getDashboard({
        hijriYear: selectedYear || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
  });

  if (isLoading) {
    return (
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] p-4 space-y-3">
        <div className="h-20 bg-[#ECEFEC] animate-pulse" />
        <div className="h-64 bg-[#ECEFEC] animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-3 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] font-semibold">
        Gagal memuat data dashboard.
      </div>
    );
  }

  const { summary, comparison, chart7Days, recentTransactions, activeHijriYear, pagination } = data;
  const totalPages = pagination.totalPages;
  const currentPage = pagination.page;
  const paginatedTransactions = recentTransactions;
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

  // Subtotal baris halaman ini
  const {
    muzakkiSum: pageMuzakkiSum,
    moneyZakatSum: pageMoneyZakatSum,
    riceZakatSum: pageRiceZakatSum,
    infaqSum: pageInfaqSum,
  } = computePageSubtotals(paginatedTransactions);

  const secondaryKpis: {
    title: string;
    value: string;
    sub?: string;
    barColor: string;
    zakatType?: 'uang' | 'beras' | 'mal';
  }[] = [
    {
      title: 'Zakat Fitrah Uang',
      value: formatRupiah(summary.uangTotal),
      sub: `${summary.uangMuzakki} Jiwa`,
      barColor: 'bg-[#107E3E]',
      zakatType: 'uang',
    },
    {
      title: 'Zakat Fitrah Beras',
      value: formatLiter(summary.berasTotal),
      sub: `${summary.berasMuzakki} Jiwa`,
      barColor: 'bg-[#2B5C7F]',
      zakatType: 'beras',
    },
    {
      title: 'Zakat Mal',
      value: formatRupiah(summary.malTotal),
      sub: `${summary.malMuzakki ?? 0} Jiwa`,
      barColor: 'bg-[#9A5B13]',
      zakatType: 'mal',
    },
    {
      title: 'Total Infaq',
      value: formatRupiah(summary.infaqTotal),
      sub: `Periode ${activeHijriYear}`,
      barColor: 'bg-[#55625B]',
    },
  ];

  const handleShareSummary = async () => {
    const targetYear = selectedYear || activeHijriYear;
    const demoParam = isDemoModeActive() ? '&mode=demo' : '';
    const shareUrl = `${window.location.origin}/ringkasan?periode=${encodeURIComponent(targetYear)}${demoParam}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedShare(true);
      showToast('Tautan ringkasan publik disalin');
      if (copiedShareTimerRef.current !== null) {
        window.clearTimeout(copiedShareTimerRef.current);
      }
      copiedShareTimerRef.current = window.setTimeout(() => {
        setCopiedShare(false);
        copiedShareTimerRef.current = null;
      }, 2500);
    } catch {
      window.prompt('Salin tautan ringkasan berikut:', shareUrl);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Document Window Frame: Header + KPI Facet Strip */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px]">
        <div className="bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 py-1.5 rounded-t-[1px] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[13.5px] font-semibold text-[#1B2620] truncate">
              Dashboard Pelayanan ZIS {ORGANIZATION.name}
            </h1>
            <p className="text-[11px] text-[#44514A] tabular-nums">
              Ringkasan penerimaan zakat dan infaq periode {activeHijriYear}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <label htmlFor="dash-periode" className="text-[11.5px] font-semibold text-[#1B2620]">
              Periode:
            </label>
            <select
              id="dash-periode"
              value={selectedYear || activeHijriYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="h-7 px-2 rounded-[2px] border border-[#8E9992] bg-white text-[12px] font-semibold text-[#1B2620] tabular-nums focus:outline-none cursor-pointer"
            >
              {(settingsData?.history || [{ id: 1, hijriYear: activeHijriYear }]).map((item, idx) => (
                <option key={item.id} value={item.hijriYear}>
                  {item.hijriYear}
                  {idx === 0 ? ' (Aktif)' : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleShareSummary}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[12px] font-semibold text-[#1B2620] cursor-pointer"
            >
              {copiedShare ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#107E3E]" />
                  <span className="text-[#107E3E]">Tautan Disalin</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-[#44514A]" />
                  <span>Bagikan Ringkasan</span>
                </>
              )}
            </button>

            <Link
              to="/transaksi/baru"
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold whitespace-nowrap"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Catat Zakat Baru</span>
            </Link>
          </div>
        </div>

        {/* 5-Column Bordered KPI Facet Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 divide-x divide-y lg:divide-y-0 divide-[#CFD6D1] bg-white">
          {/* Primary Cash Position */}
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
                  <span className="text-[#55625B]">
                    vs {prevComparison.previousHijriYear}
                  </span>
                </div>
              ) : (
                <div className="text-[11px] text-[#55625B] shrink-0 text-right lg:text-left">
                  {fallbackPrevYear ? `Belum ada data ${fallbackPrevYear}` : 'Belum ada data pembanding'}
                </div>
              )}
            </div>
          </div>

          {secondaryKpis.map((kpi) => {
            const targetUrl = kpi.zakatType
              ? `/transaksi?type=${kpi.zakatType}&periode=${encodeURIComponent(selectedYear || activeHijriYear)}`
              : null;
            return (
              <div
                key={kpi.title}
                role={targetUrl ? 'button' : undefined}
                tabIndex={targetUrl ? 0 : undefined}
                title={targetUrl ? `Lihat riwayat ${kpi.title}` : undefined}
                onClick={targetUrl ? () => navigate(targetUrl) : undefined}
                onKeyDown={
                  targetUrl
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(targetUrl);
                        }
                      }
                    : undefined
                }
                className={`flex flex-col ${
                  targetUrl
                    ? 'hover:bg-[#F7F9F7] focus-visible:bg-[#F7F9F7] cursor-pointer transition-colors'
                    : ''
                }`}
              >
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
            );
          })}
        </div>
      </div>

      {/* Baris 2: Analytical Split Cockpit (8/4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
        {/* Kiri (8 col): Chart */}
        <div className="lg:col-span-8 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden flex flex-col">
          <div className="min-h-8 py-1.5 sm:py-0 sm:h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
              <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
                Tren Penerimaan 7 Hari Terakhir
              </h2>
              <span className="text-[11px] text-[#55625B]">
                (Satuan: Rupiah)
              </span>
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
              <div className="py-10 text-center space-y-1">
                <p className="text-[12px] text-[#55625B]">
                  Tidak ada pergerakan penerimaan pada periode {activeHijriYear}.
                </p>
                <Link
                  to="/transaksi/baru"
                  className="inline-block text-[12px] font-semibold text-[#107E3E] hover:underline"
                >
                  Catat transaksi baru
                </Link>
              </div>
            ) : (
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
            )}
          </div>
        </div>

        {/* Kanan (4 col): Komposisi & Rasio Periode */}
        <div className="lg:col-span-4 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden flex flex-col">
          <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
              Komposisi &amp; Rasio Periode
            </h2>
            <span className="text-[11px] text-[#55625B] tabular-nums">{activeHijriYear}</span>
          </div>

          <div className="p-3 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-2.5">
              {/* Stacked Horizontal Allocation Bar */}
              <div>
                <div className="text-[11px] font-semibold text-[#44514A] mb-1">
                  Alokasi Saldo Rupiah
                </div>
                <div
                  className="h-4 rounded-[2px] border border-[#B8C1BB] overflow-hidden flex bg-[#ECEFEC]"
                  role="img"
                  aria-label="Komposisi saldo zakat uang, zakat mal, dan infaq"
                >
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

              {/* Mini Key-Value Table */}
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
                    <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#0C6631] font-medium">
                      Zakat Fitrah Uang
                    </td>
                    <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">
                      {formatRupiah(summary.uangTotal)}
                    </td>
                    <td className="py-1 px-2 text-right text-[#44514A]">
                      {formatPct(summary.uangTotal, totalSaldoRupiah)}
                    </td>
                  </tr>
                  <tr className="bg-[#F7F9F7]">
                    <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#7D470C] font-medium">
                      Zakat Mal
                    </td>
                    <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">
                      {formatRupiah(summary.malTotal)}
                    </td>
                    <td className="py-1 px-2 text-right text-[#44514A]">
                      {formatPct(summary.malTotal, totalSaldoRupiah)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 px-2 border-r border-[#D6DDD8] text-[#55625B] font-medium">
                      Total Infaq
                    </td>
                    <td className="py-1 px-2 text-right border-r border-[#D6DDD8] text-[#1B2620]">
                      {formatRupiah(summary.infaqTotal)}
                    </td>
                    <td className="py-1 px-2 text-right text-[#44514A]">
                      {formatPct(summary.infaqTotal, totalSaldoRupiah)}
                    </td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr className="bg-[#EFF2EF] border-t border-[#B8C1BB] font-semibold tabular-nums text-[#1B2620]">
                    <td className="py-1 px-2 border-r border-[#D6DDD8]">Total Saldo</td>
                    <td className="py-1 px-2 text-right border-r border-[#D6DDD8]">
                      {formatRupiah(totalSaldoRupiah)}
                    </td>
                    <td className="py-1 px-2 text-right">
                      {totalSaldoRupiah > 0 ? '100,0%' : '0,0%'}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Indikator Operasional Periode */}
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

      {/* Baris 3: Tabel Transaksi Terbaru */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] w-full overflow-hidden">
        <div className="h-9 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between">
          <h2 className="text-[12.5px] font-semibold text-[#1B2620] tabular-nums">
            Transaksi Terbaru ({paginatedTransactions.length})
          </h2>
          <Link
            to="/transaksi"
            className="text-[12px] font-semibold text-[#0F5A36] hover:text-[#0B4227] hover:underline"
          >
            Lihat Semua &rarr;
          </Link>
        </div>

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
                {paginatedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-7 px-3 text-center text-[12px] text-[#55625B]">
                      Tidak ada transaksi tercatat untuk periode ini.
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((tx, idx) => (
                    <tr
                      key={tx.id}
                      onClick={() => navigate(`/transaksi/${tx.id}`)}
                      className="border-b border-[#D6DDD8] odd:bg-white even:bg-[#F7F9F7] hover:bg-[#EDF2EE] transition-colors cursor-pointer"
                    >
                      <td className="w-9 py-1.5 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                        {(currentPage - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">
                        <Link
                          to={`/transaksi/${tx.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[#0F5A36] hover:text-[#0B4227] hover:underline font-semibold tabular-nums"
                        >
                          <span>{tx.receiptNumber}</span>
                        </Link>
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
    </div>
  );
}
