import { ZAKAT_BADGE } from '@shared/constants';
import type { ZakatType } from '@/lib/api';

const TAG_STYLES: Record<ZakatType, { text: string; dot: string }> = {
  uang: {
    text: 'text-[#0C6631]',
    dot: 'bg-[#107E3E]',
  },
  beras: {
    text: 'text-[#214A66]',
    dot: 'bg-[#2B5C7F]',
  },
  mal: {
    text: 'text-[#7D470C]',
    dot: 'bg-[#9A5B13]',
  },
};

interface ZakatTagProps {
  type: ZakatType;
}

/**
 * Penanda label kategori zakat untuk sel tabel dan detail transaksi.
 */
export function ZakatTag({ type }: ZakatTagProps) {
  const badge = ZAKAT_BADGE[type];
  const style = TAG_STYLES[type];
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap ${style.text}`}
    >
      <span
        aria-hidden="true"
        className={`w-2 h-2 rounded-[1px] shrink-0 ${style.dot}`}
      />
      <span>{badge.label}</span>
    </span>
  );
}
