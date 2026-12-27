import { useEffect, useId, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { formatRupiah } from '@/lib/utils';

interface TotalSaldoInfoPopoverProps {
  uangTotal: number;
  malTotal: number;
  infaqTotal: number;
  totalSaldoRupiah: number;
  activeHijriYear: string;
}

export function TotalSaldoInfoPopover({
  uangTotal,
  malTotal,
  infaqTotal,
  totalSaldoRupiah,
  activeHijriYear,
}: TotalSaldoInfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [activeHijriYear]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label="Lihat rincian total saldo masuk"
        title="Rincian total saldo masuk"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex items-center justify-center p-0.5 rounded-[2px] text-[#55625B] hover:text-[#107E3E] hover:bg-[#E6EAE6] focus-visible:text-[#107E3E] cursor-pointer"
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={popoverId}
          role="region"
          aria-label="Rincian total saldo masuk"
          className="absolute left-0 top-full mt-1.5 z-30 w-64 max-w-[calc(100vw-2rem)] bg-white border border-[#9FA9A2] rounded-[2px] shadow-md normal-case tracking-normal font-normal text-left"
        >
          <div className="bg-[#EFF2EF] border-b border-[#B8C1BB] px-3 py-1.5 flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-[#1B2620]">
              Rincian Total Saldo Masuk
            </span>
            <span className="text-[10.5px] text-[#55625B] tabular-nums shrink-0">
              {activeHijriYear}
            </span>
          </div>

          <div className="px-3 py-2 space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#0C6631] font-medium">
                <span className="w-2 h-2 bg-[#107E3E] rounded-[1px] shrink-0" aria-hidden="true" />
                <span>Zakat Fitrah Uang</span>
              </span>
              <span className="tabular-nums font-medium text-[#1B2620]">
                {formatRupiah(uangTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#7D470C] font-medium">
                <span className="w-2 h-2 bg-[#9A5B13] rounded-[1px] shrink-0" aria-hidden="true" />
                <span>Zakat Mal</span>
              </span>
              <span className="tabular-nums font-medium text-[#1B2620]">
                {formatRupiah(malTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[#55625B] font-medium">
                <span className="w-2 h-2 bg-[#5B6861] rounded-[1px] shrink-0" aria-hidden="true" />
                <span>Total Infaq</span>
              </span>
              <span className="tabular-nums font-medium text-[#1B2620]">
                {formatRupiah(infaqTotal)}
              </span>
            </div>
          </div>

          <div className="bg-[#EFF2EF] border-t border-[#B8C1BB] px-3 py-1.5 flex items-center justify-between gap-2 text-[11.5px] font-semibold text-[#1B2620]">
            <span>Total Saldo</span>
            <span className="tabular-nums">{formatRupiah(totalSaldoRupiah)}</span>
          </div>

          <div className="px-3 py-1.5 border-t border-[#E2E6E2] text-[10.5px] text-[#55625B] leading-snug">
            Zakat Fitrah Beras tidak termasuk saldo Rupiah.
          </div>
        </div>
      )}
    </div>
  );
}
