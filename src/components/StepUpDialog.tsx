import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { ModalDialog } from '@/components/ModalDialog';

interface StepUpDialogProps {
  open: boolean;
  onSuccess: (token: string) => void;
  onCancel: () => void;
}

export function StepUpDialog({ open, onSuccess, onCancel }: StepUpDialogProps) {
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setErrorMsg('');
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setErrorMsg('Password wajib diisi.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await api.stepUp(password);
      setPassword('');
      onSuccess(res.stepUpToken);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Gagal memverifikasi password. Silakan coba lagi.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onCancel}
      title="Konfirmasi Keamanan"
      titleIcon={<ShieldCheck className="w-3.5 h-3.5 text-[#A68232] shrink-0" />}
      busy={submitting}
      closeOnBackdrop={false}
      maxWidthClass="max-w-sm"
      zIndexClass="z-60"
      initialFocusRef={inputRef}
    >
      <form onSubmit={handleSubmit}>
        <div className="p-4 space-y-3">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Masukkan password akun Anda untuk melanjutkan aksi ini.
          </p>

          {errorMsg && (
            <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] items-center gap-2">
            <label
              htmlFor="step-up-password"
              className="text-[11.5px] font-semibold text-[#1B2620]"
            >
              Password Anda:
            </label>
            <input
              ref={inputRef}
              id="step-up-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              className="w-full h-7 px-2 text-[12px] border border-[#8E9992] rounded-[2px] bg-white text-[#1B2620] focus:outline-none focus:border-[#107E3E] focus:bg-[#FFFCE8]"
              placeholder="Masukkan password"
            />
          </div>
        </div>

        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="h-7 px-3 text-[12px] font-semibold text-[#1B2620] bg-[#EFF2EF] border border-[#97A29B] hover:bg-[#E1E6E2] rounded-[2px] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-7 px-3 text-[12px] font-semibold text-white bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] disabled:opacity-60 rounded-[2px] cursor-pointer"
          >
            {submitting ? 'Memverifikasi...' : 'Konfirmasi'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
