import { useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useReactToPrint } from 'react-to-print';
import { ArrowLeft, Printer, Trash2, Edit2, AlertCircle, Copy } from 'lucide-react';
import { api, AuthUser, ZakatType } from '@/lib/api';
import { formatDateTime, formatLiter, formatRupiah, formatThousands, parseDigits } from '@/lib/utils';
import { ReceiptPrint, RECEIPT_PAGE_STYLE } from '@/components/ReceiptPrint';
import { calculateTransaction } from '@shared/calculate';
import { ZakatTag } from '@/components/ZakatTag';
import { useToast } from '@/components/MessageToast';
import { ModalDialog } from '@/components/ModalDialog';

interface TransactionDetailPageProps {
  user: AuthUser;
}

export function TransactionDetailPage({ user }: TransactionDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const txId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const printRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Edit state
  const [editType, setEditType] = useState<ZakatType>('uang');
  const [editNames, setEditNames] = useState<string[]>([]);
  const [editMalAmount, setEditMalAmount] = useState(0);
  const [editInfaq, setEditInfaq] = useState(0);
  const [editPaid, setEditPaid] = useState(0);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['transaction', txId],
    queryFn: () => api.getTransaction(txId),
    enabled: !Number.isNaN(txId),
  });

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: data?.transaction.receiptNumber || 'Kwitansi-Zakat',
    pageStyle: RECEIPT_PAGE_STYLE,
  });

  const openEditModal = () => {
    if (!data) return;
    setEditType(data.transaction.zakatType);
    setEditNames(data.muzakkis.map((m) => m.name.toUpperCase()));
    setEditMalAmount(data.transaction.zakatMoneyAmount);
    setEditInfaq(data.transaction.infaqAmount);
    setEditPaid(data.transaction.amountPaid);
    setActionError(null);
    setShowEditModal(true);
  };

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteTransaction(txId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/transaksi', { replace: true });
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Gagal menghapus transaksi');
    },
  });

  const editMutation = useMutation({
    mutationFn: () =>
      api.updateTransaction(txId, {
        zakatType: editType,
        muzakkiNames: editNames.map((n) => n.trim().toUpperCase()).filter(Boolean),
        zakatMoneyAmount: editType === 'mal' ? editMalAmount : 0,
        zakatRiceAmount: 0,
        infaqAmount: editInfaq,
        amountPaid: editPaid,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transaction', txId] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setShowEditModal(false);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Gagal memperbarui transaksi');
    },
  });

  const deleting = deleteMutation.isPending;
  const savingEdit = editMutation.isPending;

  const handleDelete = () => {
    setActionError(null);
    deleteMutation.mutate();
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    editMutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="space-y-2.5">
        <div className="h-14 bg-white border border-[#9FA9A2] rounded-[2px] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-7 h-56 bg-white border border-[#9FA9A2] rounded-[2px] animate-pulse" />
          <div className="lg:col-span-5 h-56 bg-white border border-[#9FA9A2] rounded-[2px] animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="p-3 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex flex-wrap items-center justify-between gap-3">
        <span>Gagal memuat detail transaksi atau transaksi tidak ditemukan.</span>
        <button
          type="button"
          onClick={() => refetch()}
          className="h-7 px-2.5 rounded-[2px] border border-[#DF9A9A] bg-white text-[#A80000] text-[11.5px] font-semibold hover:bg-[#FEE2E2] cursor-pointer"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  const { transaction, muzakkis } = data;
  const originalMoneyPerMuzakki =
    transaction.zakatType === 'uang' && transaction.muzakkiCount > 0
      ? Math.round(transaction.zakatMoneyAmount / transaction.muzakkiCount)
      : 0;
  const originalRicePerMuzakki =
    transaction.zakatType === 'beras' && transaction.muzakkiCount > 0
      ? Number((transaction.zakatRiceAmount / transaction.muzakkiCount).toFixed(2))
      : 0;
  const editCalc = calculateTransaction({
    zakatType: editType,
    muzakkiCount: editNames.length,
    moneyPerMuzakki: originalMoneyPerMuzakki,
    ricePerMuzakki: originalRicePerMuzakki,
    zakatMoneyAmount: editType === 'mal' ? editMalAmount : 0,
    infaqAmount: editInfaq,
    amountPaid: editPaid,
  });
  const isEditPaidDisabled = editType === 'beras' && editInfaq === 0;
  const editHasEmptyName = editNames.some((n) => !n.trim());
  const canSaveEdit = editCalc.ok && !editHasEmptyName && !savingEdit;
  const editRawChange = (isEditPaidDisabled ? 0 : editPaid) - editCalc.totalMoneyDue;
  const isEditUnderpaid = !isEditPaidDisabled && editRawChange < 0;

  return (
    <div className="space-y-2.5">
      {/* Header */}
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        <div className="bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/transaksi"
              aria-label="Kembali ke Riwayat Transaksi"
              className="h-7 w-7 inline-flex items-center justify-center rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[14px] sm:text-[15px] font-semibold tracking-tight text-[#1B2620] tabular-nums">
                  {transaction.receiptNumber}
                </h1>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(transaction.receiptNumber);
                      showToast('No. kwitansi disalin');
                    } catch {
                      // Ignore clipboard failure
                    }
                  }}
                  title="Salin nomor kwitansi"
                  aria-label="Salin nomor kwitansi"
                  className="p-1 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] hover:border-[#107E3E] text-[#44514A] hover:text-[#107E3E] cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <ZakatTag type={transaction.zakatType} />
              </div>
              <p className="text-[11px] text-[#44514A] mt-0.5 tabular-nums">
                Dicatat pada {formatDateTime(transaction.createdAt)} oleh {transaction.officerName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handlePrint()}
              className="inline-flex items-center gap-1.5 h-7 px-3 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Ulang Kwitansi</span>
            </button>

            {(user.role === 'superadmin' || user.role === 'demo') && (
              <>
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] text-[12px] font-semibold cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(true)}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[#55625B] hover:bg-[#FBECEC] hover:text-[#A80000] hover:border-[#DF9A9A] transition-colors duration-150 text-[12px] font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Hapus</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Detail Split Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
        <div className="lg:col-span-7 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
          <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center">
            <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
              Daftar Muzakki ({transaction.muzakkiCount} Jiwa)
            </h2>
          </div>
          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
            {muzakkis.map((m, idx) => (
              <div key={m.id} className="px-2.5 py-2 rounded-[2px] bg-[#F7F9F7] border border-[#D6DDD8] flex items-center gap-2">
                <span className="w-5 h-5 rounded-[2px] bg-[#ECEFEC] border border-[#B8C1BB] tabular-nums text-[11px] font-semibold text-[#44514A] flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="text-[#1B2620] font-semibold">{m.name}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
          <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center">
            <h2 className="text-[12.5px] font-semibold text-[#1B2620]">
              Rincian Pembayaran
            </h2>
          </div>
          <div className="divide-y divide-[#D6DDD8] text-[12px]">
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Tahun Hijriah</span>
              <span className="font-semibold text-[#1B2620] tabular-nums">{transaction.hijriYear}</span>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Jenis Zakat</span>
              <span className="font-semibold uppercase text-[#1B2620]">{transaction.zakatType}</span>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Nominal Zakat</span>
              <span className="font-semibold tabular-nums text-[#1B2620]">
                {transaction.zakatType === 'beras'
                  ? formatLiter(transaction.zakatRiceAmount)
                  : formatRupiah(transaction.zakatMoneyAmount)}
              </span>
            </div>
            <div className="px-3 py-2 flex justify-between">
              <span className="text-[#55625B]">Infaq</span>
              <span className="font-semibold tabular-nums text-[#1B2620]">{formatRupiah(transaction.infaqAmount)}</span>
            </div>
            <div className="px-3 py-2.5 flex justify-between bg-[#EFF2EF] font-semibold text-[#1B2620] text-[12.5px]">
              <span>Total Dibayar (Uang)</span>
              <span className="tabular-nums">{formatRupiah(transaction.totalMoneyDue)}</span>
            </div>
            <div className="px-3 py-2 flex justify-between text-[#55625B]">
              <span>Uang Diterima</span>
              <span className="tabular-nums font-semibold text-[#1B2620]">{formatRupiah(transaction.amountPaid)}</span>
            </div>
            <div className="px-3 py-2 flex justify-between text-[#55625B]">
              <span>Kembalian</span>
              <span className="tabular-nums font-semibold text-[#107E3E]">{formatRupiah(transaction.changeAmount)}</span>
            </div>
          </div>
        </div>
      </div>

      {user.role !== 'superadmin' && user.role !== 'demo' && (
        <div className="px-3 py-2 rounded-[2px] bg-white border border-[#9FA9A2] text-[12px] text-[#44514A] flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-[#55625B] shrink-0 mt-0.5" />
          <p>
            Fitur <span className="font-semibold text-[#1B2620]">Edit</span> dan{' '}
            <span className="font-semibold text-[#1B2620]">Hapus</span> data transaksi hanya dimiliki
            oleh <span className="font-semibold text-[#1B2620]">Administrator</span>. Jika terdapat
            kesalahan data, silakan hubungi Administrator dengan menyertakan nomor kwitansi (
            <span className="font-semibold text-[#1B2620] tabular-nums">{transaction.receiptNumber}</span>
            ) atau nama muzakki.
          </p>
        </div>
      )}

      {/* Hidden Print Component */}
      <div className="hidden">
        <ReceiptPrint ref={printRef} transaction={transaction} muzakkis={muzakkis} />
      </div>

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        title="Hapus Transaksi?"
        busy={deleting}
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 space-y-3">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Transaksi <span className="font-semibold tabular-nums text-[#1B2620]">{transaction.receiptNumber}</span>{' '}
            akan dihapus permanen beserta daftar muzakki-nya.
          </p>
          {actionError && (
            <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{actionError}</span>
            </div>
          )}
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={() => setShowDeleteModal(false)}
            className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="h-7 px-3.5 rounded-[2px] bg-[#A80000] border border-[#7F1D1D] hover:bg-[#8A0000] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {deleting ? 'Menghapus...' : 'Ya, Hapus'}
          </button>
        </div>
      </ModalDialog>

      {/* Edit Modal */}
      <ModalDialog
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={<span className="tabular-nums">Edit Transaksi {transaction.receiptNumber}</span>}
        busy={savingEdit}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveEdit}>
          <div className="p-4 space-y-3">
            {actionError && (
              <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px]">
                {actionError}
              </div>
            )}
            {editType === 'mal' && (
              <div>
                <label htmlFor="edit-mal-amount" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Nominal Zakat Mal (Rp)
                </label>
                <input
                  id="edit-mal-amount"
                  type="text"
                  inputMode="numeric"
                  value={formatThousands(editMalAmount)}
                  onChange={(e) => setEditMalAmount(parseDigits(e.target.value))}
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
                />
              </div>
            )}
            <div>
              <label htmlFor="edit-infaq-amount" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Infaq (Rp)
              </label>
              <input
                id="edit-infaq-amount"
                type="text"
                inputMode="numeric"
                value={formatThousands(editInfaq)}
                onChange={(e) => setEditInfaq(parseDigits(e.target.value))}
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620]"
              />
            </div>
            <div>
              <label htmlFor="edit-amount-paid" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Uang Yang Dibayarkan (Rp)
              </label>
              <input
                id="edit-amount-paid"
                type="text"
                inputMode="numeric"
                disabled={isEditPaidDisabled}
                value={isEditPaidDisabled ? '' : formatThousands(editPaid)}
                onChange={(e) => setEditPaid(parseDigits(e.target.value))}
                placeholder={isEditPaidDisabled ? 'Nonaktif (Infaq Rp0)' : 'Masukkan nominal uang'}
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] tabular-nums text-[#1B2620] disabled:bg-[#ECEFEC] disabled:border-[#B8C1BB] disabled:text-[#55625B] disabled:cursor-not-allowed"
              />
            </div>
            <div className="rounded-[2px] bg-[#F2F5F2] border border-[#D6DDD8] p-2.5 text-[12px] space-y-1">
              <div className="flex justify-between">
                <span className="text-[#44514A]">Total Zakat &amp; Infaq (Uang)</span>
                <span className="font-semibold text-[#1B2620] tabular-nums">
                  {formatRupiah(editCalc.totalMoneyDue)}
                </span>
              </div>
              {!isEditPaidDisabled && (
                <div className="flex justify-between">
                  <span className="text-[#44514A]">
                    {isEditUnderpaid ? 'Kurang Bayar' : 'Kembalian'}
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      isEditUnderpaid ? 'text-[#A80000]' : 'text-[#107E3E]'
                    }`}
                  >
                    {formatRupiah(Math.abs(editRawChange))}
                  </span>
                </div>
              )}
              {!editCalc.ok && editCalc.error && (
                <p className="text-[#A80000] font-semibold pt-0.5">{editCalc.error}</p>
              )}
            </div>
            <div>
              <label className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Nama Muzakki
              </label>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {editNames.map((n, i) => (
                  <input
                    key={i}
                    type="text"
                    required
                    aria-label={`Nama muzakki ke-${i + 1}`}
                    value={n}
                    onChange={(e) => {
                      const next = [...editNames];
                      next[i] = e.target.value.toUpperCase();
                      setEditNames(next);
                    }}
                    className="w-full h-7 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] uppercase text-[#1B2620]"
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
            <button
              type="button"
              disabled={savingEdit}
              onClick={() => setShowEditModal(false)}
              className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!canSaveEdit}
              className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
