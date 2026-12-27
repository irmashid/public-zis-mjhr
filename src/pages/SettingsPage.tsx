import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle, Edit2, Trash2, ChevronLeft, ChevronRight, Lock, X } from 'lucide-react';
import { api, AuthUser, ZakatSetting } from '@/lib/api';
import { cn, formatDateTime, formatLiter, formatRupiah, formatThousands, parseDigits } from '@/lib/utils';
import { normalizeHijriYear } from '@shared/schemas';
import { ModalDialog } from '@/components/ModalDialog';

interface SettingsPageProps {
  user: AuthUser;
}

export function SettingsPage({ user }: SettingsPageProps) {
  const isSuperadmin = user.role === 'superadmin' || user.role === 'demo';
  const [accessDeniedOpen, setAccessDeniedOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
  });

  const [hijriYear, setHijriYear] = useState('');
  const [moneyPerMuzakki, setMoneyPerMuzakki] = useState(0);
  const [ricePerMuzakkiInput, setRicePerMuzakkiInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmAddOpen, setConfirmAddOpen] = useState(false);
  const [addSuccessOpen, setAddSuccessOpen] = useState(false);
  const [lastSavedPeriod, setLastSavedPeriod] = useState('');
  const [pendingDeleteItem, setPendingDeleteItem] = useState<ZakatSetting | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(1);
  const PAGE_SIZE = 15;
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit history modal state
  const [editingItem, setEditingItem] = useState<ZakatSetting | null>(null);
  const [editHijri, setEditHijri] = useState('');
  const [editMoney, setEditMoney] = useState(50000);
  const [editRiceInput, setEditRiceInput] = useState('3.5');
  const [savingEdit, setSavingEdit] = useState(false);

  const sanitizeDecimalInput = (raw: string): string => {
    const cleaned = raw.replace(/[^0-9.,]/g, '');
    const match = cleaned.match(/^(\d*)([.,]\d*)?/);
    return match ? match[0] : '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperadmin) {
      setAccessDeniedOpen(true);
      return;
    }
    const parsedRice = Number(ricePerMuzakkiInput.replace(',', '.'));
    if (!ricePerMuzakkiInput.trim() || Number.isNaN(parsedRice) || parsedRice < 0.5) {
      setErrorMsg('Nominal beras wajib diisi (minimal 0.5 Liter, gunakan titik atau koma untuk desimal, misal: 3.5).');
      return;
    }
    setSavedMsg(null);
    setErrorMsg(null);
    setConfirmAddOpen(true);
  };

  const confirmSaveSettings = async () => {
    const parsedRice = Number(ricePerMuzakkiInput.replace(',', '.'));
    const normalizedPeriod = normalizeHijriYear(hijriYear);
    setSaving(true);
    setErrorMsg(null);
    try {
      await api.updateSettings({
        hijriYear: normalizedPeriod,
        moneyPerMuzakki: Number(moneyPerMuzakki),
        ricePerMuzakki: parsedRice,
      });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setLastSavedPeriod(normalizedPeriod);
      setHijriYear('');
      setMoneyPerMuzakki(0);
      setRicePerMuzakkiInput('');
      setConfirmAddOpen(false);
      setAddSuccessOpen(true);
    } catch (err) {
      setConfirmAddOpen(false);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (item: ZakatSetting) => {
    setEditingItem(item);
    setEditHijri(item.hijriYear);
    setEditMoney(item.moneyPerMuzakki);
    setEditRiceInput(String(item.ricePerMuzakki));
    setErrorMsg(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const parsedEditRice = Number(editRiceInput.replace(',', '.'));
    if (!editRiceInput.trim() || Number.isNaN(parsedEditRice) || parsedEditRice < 0.5) {
      setErrorMsg('Nominal beras wajib diisi (minimal 0.5 Liter, gunakan titik atau koma untuk desimal, misal: 3.5).');
      return;
    }
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await api.updateSettingById(editingItem.id, {
        hijriYear: normalizeHijriYear(editHijri),
        moneyPerMuzakki: Number(editMoney),
        ricePerMuzakki: parsedEditRice,
      });
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setEditingItem(null);
      setSavedMsg('Riwayat pengaturan berhasil diperbarui.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui riwayat.');
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDeleteItem) return;
    setDeleting(true);
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await api.deleteSettingById(pendingDeleteItem.id);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setSavedMsg(`Riwayat periode ${pendingDeleteItem.hijriYear} berhasil dihapus.`);
      setPendingDeleteItem(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus riwayat.');
      setPendingDeleteItem(null);
    } finally {
      setDeleting(false);
    }
  };

  if (isLoading) {
    return <div className="text-sm text-[#56635D]">Memuat pengaturan...</div>;
  }

  if (isError) {
    return (
      <div className="px-3 py-2.5 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>Gagal memuat pengaturan zakat. Periksa koneksi atau coba lagi.</span>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          className="h-7 px-3 rounded-[2px] bg-white border border-[#DF9A9A] hover:bg-[#FFF5F5] text-[#A80000] text-[11.5px] font-semibold cursor-pointer shrink-0"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const history = data?.history || (data?.setting ? [data.setting] : []);
  const totalSlides = Math.max(1, Math.ceil(history.length / PAGE_SIZE));
  const safeSlide = Math.min(currentSlide, totalSlides);
  const paginatedHistory = history.slice(
    (safeSlide - 1) * PAGE_SIZE,
    safeSlide * PAGE_SIZE
  );

  return (
    <div className="space-y-2.5">
      {savedMsg && (
        <div className="px-3 py-2 rounded-[2px] bg-[#EDF7F2] border border-[#9CC9AF] text-[#0C6631] text-[12px] font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="px-3 py-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {history.length === 0 && (
        <div className="px-3 py-2 rounded-[2px] bg-[#FDF6EC] border border-[#DFC18D] text-[#7A4200] text-[12px] font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-[#9A6B00]" />
          <span>
            {isSuperadmin
              ? 'Pengaturan zakat belum dibuat. Silakan tambahkan periode pertama melalui formulir di bawah ini.'
              : 'Pengaturan zakat belum dibuat. Hubungi Administrator untuk menambahkan periode aktif.'}
          </span>
        </div>
      )}

      {/* Window Frame: Parameter Periode & Tarif */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between gap-2">
          <h1 className="text-[13px] font-semibold text-[#1B2620]">
            Pengaturan Zakat | Parameter Periode &amp; Nominal Zakat
          </h1>
          {isSuperadmin ? (
            <span className="text-[11px] text-[#44514A] hidden sm:inline">
              Berlaku untuk transaksi baru
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#B8C1BB] bg-[#F2F5F2] text-[#44514A] text-[11px] font-medium">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Mode Baca Saja</span>
            </span>
          )}
        </div>

        {isSuperadmin ? (
          <form onSubmit={handleSubmit} className="p-3 bg-[#F8FAF8] space-y-2.5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] sm:items-center gap-1.5">
                <label htmlFor="setting-hijri-year" className="text-[11.5px] font-semibold text-[#1B2620]">
                  Tahun Hijriah:
                </label>
                <div className="relative">
                  <input
                    id="setting-hijri-year"
                    type="text"
                    required
                    value={hijriYear}
                    onChange={(e) => setHijriYear(e.target.value)}
                    placeholder="Contoh: 1447 H"
                    className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                  />
                  {hijriYear !== '' && (
                    <button
                      type="button"
                      onClick={() => setHijriYear('')}
                      aria-label="Hapus tahun hijriah"
                      title="Hapus tahun hijriah"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr] sm:items-center gap-1.5">
                <label htmlFor="setting-money" className="text-[11.5px] font-semibold text-[#1B2620]">
                  Fitrah Uang / Jiwa (Rp):
                </label>
                <div className="relative">
                  <input
                    id="setting-money"
                    type="text"
                    inputMode="numeric"
                    required
                    value={formatThousands(moneyPerMuzakki)}
                    onChange={(e) => setMoneyPerMuzakki(parseDigits(e.target.value))}
                    placeholder="Contoh: 50.000"
                    className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620] placeholder:text-[#55625B]"
                  />
                  {moneyPerMuzakki > 0 && (
                    <button
                      type="button"
                      onClick={() => setMoneyPerMuzakki(0)}
                      aria-label="Hapus nominal uang per jiwa"
                      title="Hapus nominal uang per jiwa"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[155px_1fr] sm:items-center gap-1.5">
                <label htmlFor="setting-rice" className="text-[11.5px] font-semibold text-[#1B2620]">
                  Fitrah Beras / Jiwa (L):
                </label>
                <div className="relative">
                  <input
                    id="setting-rice"
                    type="text"
                    inputMode="decimal"
                    required
                    value={ricePerMuzakkiInput}
                    onChange={(e) => setRicePerMuzakkiInput(sanitizeDecimalInput(e.target.value))}
                    placeholder="Misal: 3.5 atau 3,5"
                    className="w-full h-7 pl-2 pr-7 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620] placeholder:text-[#55625B]"
                  />
                  {ricePerMuzakkiInput !== '' && (
                    <button
                      type="button"
                      onClick={() => setRicePerMuzakkiInput('')}
                      aria-label="Hapus nominal beras per jiwa"
                      title="Hapus nominal beras per jiwa"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded-[2px] text-[#55625B] hover:text-[#1B2620] hover:bg-[#E6EAE6] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#D6DDD8]">
              <button
                type="submit"
                disabled={saving}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer shrink-0"
              >
                {saving ? 'Menyimpan...' : 'Tambah Pengaturan'}
              </button>
              <p className="text-[11px] text-[#55625B] leading-snug">
                Pastikan data sudah benar karena memengaruhi perhitungan zakat, kwitansi, dan laporan.
              </p>
            </div>
          </form>
        ) : (
          <div className="px-3 py-2.5 bg-[#F8FAF8] text-[#44514A] text-[12px] flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[#55625B] shrink-0" />
            <span>Hanya Administrator yang dapat menambah, mengubah, atau menghapus pengaturan zakat.</span>
          </div>
        )}
      </div>

      {/* Matrix Grid: Riwayat Tahun Hijriah & Tarif */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between">
          <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
            Riwayat Tahun Hijriah &amp; Nominal Zakat ({history.length})
          </h2>
        </div>

        <div className="relative">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#E6EAE6] border-b border-[#B8C1BB] h-8 text-[11.5px] font-semibold text-[#1B2620]">
                  <th className="w-9 px-2 text-right border-r border-[#D6DDD8]">#</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Tahun Hijriah</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Status</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Nominal Uang / Jiwa</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] text-right whitespace-nowrap">Nominal Beras / Jiwa</th>
                  <th className="px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">Diperbarui</th>
                  {isSuperadmin && <th className="px-2.5 text-right whitespace-nowrap">Aksi</th>}
                </tr>
              </thead>
              <tbody className="text-[12px] bg-white">
                {paginatedHistory.map((item, idx) => {
                  const isActive = item.id === history[0]?.id;
                  return (
                    <tr key={item.id} className="border-b border-[#D6DDD8] even:bg-[#F7F9F7] hover:bg-[#FFF7DB] transition-colors">
                      <td className="w-9 py-1.5 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                        {(safeSlide - 1) * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] font-semibold text-[#1B2620] tabular-nums whitespace-nowrap">
                        {item.hijriYear}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] whitespace-nowrap">
                        {isActive ? (
                          <span className="px-1.5 py-0.5 rounded-[2px] border border-[#9CC9AF] bg-[#EDF7F2] text-[#0C6631] text-[10.5px] font-semibold">
                            Aktif
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-[2px] border border-[#D6DDD8] bg-[#F2F5F2] text-[#55625B] text-[10.5px] font-medium">
                            Arsip
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right tabular-nums font-semibold text-[#1B2620]">
                        {formatRupiah(item.moneyPerMuzakki)}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-right tabular-nums font-semibold text-[#1B2620]">
                        {formatLiter(item.ricePerMuzakki)}
                      </td>
                      <td className="py-1.5 px-2.5 border-r border-[#D6DDD8] text-[11px] text-[#55625B] tabular-nums whitespace-nowrap">
                        {item.updatedAt ? formatDateTime(item.updatedAt) : '-'}
                      </td>
                      {isSuperadmin && (
                        <td className="py-1.5 px-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {isActive && (
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#1B2620] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] cursor-pointer"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isActive || history.length <= 1}
                              title={
                                isActive
                                  ? 'Pengaturan aktif tidak dapat dihapus'
                                  : 'Hapus riwayat pengaturan'
                              }
                              onClick={() => setPendingDeleteItem(item)}
                              className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#55625B] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#FBECEC] hover:text-[#A80000] hover:border-[#DF9A9A] disabled:bg-[#F2F4F2] disabled:border-[#D6DDD8] disabled:text-[#9DA7A0] disabled:cursor-not-allowed cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        {history.length > 0 && (
          <div className="h-9 px-3 border-t border-[#B8C1BB] bg-[#F2F4F2] flex items-center justify-between text-[11.5px] text-[#44514A]">
            <span className="tabular-nums">
              Halaman <strong className="font-semibold text-[#1B2620]">{safeSlide}</strong> dari{' '}
              <strong className="font-semibold text-[#1B2620]">{totalSlides}</strong>
            </span>
            {totalSlides > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeSlide <= 1}
                  onClick={() => setCurrentSlide((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safeSlide >= totalSlides}
                  onClick={() => setCurrentSlide((s) => Math.min(totalSlides, s + 1))}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Peringatan Akses Terbatas */}
      <ModalDialog
        open={accessDeniedOpen}
        onClose={() => setAccessDeniedOpen(false)}
        title="Akses Terbatas"
        titleIcon={<AlertCircle className="w-3.5 h-3.5 text-[#FBE39E] shrink-0" />}
        maxWidthClass="max-w-sm"
        zIndexClass="z-70"
      >
        <div className="p-4">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Fitur ini hanya dapat diakses oleh <span className="font-semibold text-[#1B2620]">Administrator</span>.
          </p>
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end">
          <button
            type="button"
            onClick={() => setAccessDeniedOpen(false)}
            className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </ModalDialog>

      {/* Modal Edit Riwayat */}
      <ModalDialog
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={editingItem ? `Edit Pengaturan (${editingItem.hijriYear})` : 'Edit Pengaturan'}
        busy={savingEdit}
        maxWidthClass="max-w-md"
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit}>
            <div className="p-4 space-y-3">
              <div>
                <label htmlFor="edit-setting-hijri" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Tahun Hijriah
                </label>
                <div className="relative">
                  <input
                    id="edit-setting-hijri"
                    type="text"
                    required
                    value={editHijri}
                    onChange={(e) => setEditHijri(e.target.value)}
                    className="w-full h-8 pl-2.5 pr-8 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620]"
                  />
                  <button
                    type="button"
                    disabled={!editHijri}
                    onClick={() => setEditHijri('')}
                    aria-label="Reset tahun hijriah"
                    title="Reset tahun hijriah"
                    className={cn(
                      'absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-[2px]',
                      !editHijri
                        ? 'text-[#B8C1BB] cursor-not-allowed'
                        : 'text-[#55625B] hover:text-[#A80000] hover:bg-[#FBECEC] cursor-pointer'
                    )}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="edit-setting-money" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Nominal Zakat Uang / Jiwa (Rp)
                </label>
                <div className="relative">
                  <input
                    id="edit-setting-money"
                    type="text"
                    inputMode="numeric"
                    required
                    value={formatThousands(editMoney)}
                    onChange={(e) => setEditMoney(parseDigits(e.target.value))}
                    className="w-full h-8 pl-2.5 pr-8 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
                  />
                  <button
                    type="button"
                    disabled={editMoney === 0}
                    onClick={() => setEditMoney(0)}
                    aria-label="Reset nominal zakat uang per jiwa"
                    title="Reset nominal zakat uang per jiwa"
                    className={cn(
                      'absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-[2px]',
                      editMoney === 0
                        ? 'text-[#B8C1BB] cursor-not-allowed'
                        : 'text-[#55625B] hover:text-[#A80000] hover:bg-[#FBECEC] cursor-pointer'
                    )}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="edit-setting-rice" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Nominal Zakat Beras / Jiwa (Liter)
                </label>
                <div className="relative">
                  <input
                    id="edit-setting-rice"
                    type="text"
                    inputMode="decimal"
                    required
                    value={editRiceInput}
                    onChange={(e) => setEditRiceInput(sanitizeDecimalInput(e.target.value))}
                    placeholder="Misal: 3.5 atau 3,5"
                    className="w-full h-8 pl-2.5 pr-8 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
                  />
                  <button
                    type="button"
                    disabled={!editRiceInput}
                    onClick={() => setEditRiceInput('')}
                    aria-label="Reset nominal zakat beras per jiwa"
                    title="Reset nominal zakat beras per jiwa"
                    className={cn(
                      'absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-[2px]',
                      !editRiceInput
                        ? 'text-[#B8C1BB] cursor-not-allowed'
                        : 'text-[#55625B] hover:text-[#A80000] hover:bg-[#FBECEC] cursor-pointer'
                    )}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingItem(null)}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {savingEdit ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Modal Konfirmasi Tambah Pengaturan */}
      <ModalDialog
        open={confirmAddOpen}
        onClose={() => setConfirmAddOpen(false)}
        title="Konfirmasi Tambah Pengaturan"
        busy={saving}
        maxWidthClass="max-w-md"
      >
        <div className="p-4 space-y-3">
          <p className="text-[12px] text-[#44514A]">
            Periksa kembali data sebelum disimpan ke sistem.
          </p>
          <div className="bg-[#F2F5F2] border border-[#D6DDD8] rounded-[2px] divide-y divide-[#D6DDD8] text-[12px]">
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Periode Hijriah</span>
              <span className="font-semibold text-[#1B2620]">{normalizeHijriYear(hijriYear)}</span>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Nominal Uang / Jiwa</span>
              <span className="font-semibold text-[#1B2620] tabular-nums">{formatRupiah(Number(moneyPerMuzakki))}</span>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Nominal Beras / Jiwa</span>
              <span className="font-semibold text-[#1B2620] tabular-nums">{formatLiter(Number(ricePerMuzakkiInput.replace(',', '.')))}</span>
            </div>
          </div>
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmAddOpen(false)}
            className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={confirmSaveSettings}
            className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </ModalDialog>

      {/* Modal Berhasil Tambah Pengaturan */}
      <ModalDialog
        open={addSuccessOpen}
        onClose={() => setAddSuccessOpen(false)}
        title="Pengaturan Tersimpan"
        titleIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#88DFAA] shrink-0" />}
        maxWidthClass="max-w-sm"
      >
        <div className="p-4">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Periode <strong className="text-[#1B2620]">{lastSavedPeriod}</strong> telah ditambahkan dan aktif digunakan.
          </p>
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end">
          <button
            type="button"
            onClick={() => setAddSuccessOpen(false)}
            className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      </ModalDialog>

      {/* Modal Konfirmasi Hapus Riwayat */}
      <ModalDialog
        open={Boolean(pendingDeleteItem)}
        onClose={() => setPendingDeleteItem(null)}
        title="Hapus Riwayat Pengaturan"
        busy={deleting}
        maxWidthClass="max-w-md"
      >
        {pendingDeleteItem && (
          <>
            <div className="p-4 space-y-3">
              <p className="text-[12px] text-[#44514A]">
                Tindakan ini tidak dapat dibatalkan.
              </p>
              <div className="bg-[#F2F5F2] border border-[#D6DDD8] rounded-[2px] divide-y divide-[#D6DDD8] text-[12px]">
                <div className="px-3 py-2 flex justify-between">
                  <span className="text-[#55625B]">Periode Hijriah</span>
                  <span className="font-semibold text-[#1B2620]">{pendingDeleteItem.hijriYear}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="text-[#55625B]">Nominal Uang / Jiwa</span>
                  <span className="font-semibold text-[#1B2620] tabular-nums">{formatRupiah(pendingDeleteItem.moneyPerMuzakki)}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="text-[#55625B]">Nominal Beras / Jiwa</span>
                  <span className="font-semibold text-[#1B2620] tabular-nums">{formatLiter(pendingDeleteItem.ricePerMuzakki)}</span>
                </div>
              </div>
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDeleteItem(null)}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="h-7 px-3.5 rounded-[2px] bg-[#A80000] border border-[#7F1D1D] hover:bg-[#8A0000] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </>
        )}
      </ModalDialog>
    </div>
  );
}
