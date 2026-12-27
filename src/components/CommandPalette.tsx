import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  LayoutDashboard,
  PlusCircle,
  History,
  Users,
  Settings,
  Globe,
  Banknote,
  Wheat,
  Coins,
  CornerDownLeft,
  X,
  Lock,
} from 'lucide-react';
import { isDemoModeActive } from '@/lib/api';

interface CommandItem {
  id: string;
  label: string;
  group: 'Navigasi' | 'Aksi Cepat';
  keywords: string;
  icon: typeof LayoutDashboard;
  restricted?: boolean;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  canManageUsers: boolean;
  onRestrictedUsers?: () => void;
  activeHijriYear?: string;
}

export function CommandPalette({
  open,
  onClose,
  canManageUsers,
  onRestrictedUsers,
  activeHijriYear,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveRef = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();

  const items: CommandItem[] = useMemo(() => {
    const demoParam = isDemoModeActive() ? '&mode=demo' : '';
    const periodeParam = activeHijriYear ? `periode=${encodeURIComponent(activeHijriYear)}` : '';
    const publicPath = `/ringkasan${periodeParam || demoParam ? `?${[periodeParam, demoParam.replace(/^&/, '')].filter(Boolean).join('&')}` : ''}`;

    const list: CommandItem[] = [
      {
        id: 'nav-dashboard',
        label: 'Dashboard Pelayanan ZIS',
        group: 'Navigasi',
        keywords: 'dashboard beranda ringkasan home',
        icon: LayoutDashboard,
        action: () => navigate('/'),
      },
      {
        id: 'nav-new',
        label: 'Catat Transaksi Zakat',
        group: 'Navigasi',
        keywords: 'catat zakat baru transaksi tambah input',
        icon: PlusCircle,
        action: () => navigate('/transaksi/baru'),
      },
      {
        id: 'nav-history',
        label: 'Riwayat Transaksi & Ekspor',
        group: 'Navigasi',
        keywords: 'riwayat transaksi excel pdf laporan kwitansi',
        icon: History,
        action: () => navigate('/transaksi'),
      },
      {
        id: 'nav-users',
        label: 'Manajemen User',
        group: 'Navigasi',
        keywords: 'user pengguna petugas admin akun',
        icon: Users,
        restricted: !canManageUsers,
        action: canManageUsers
          ? () => navigate('/pengguna')
          : () => onRestrictedUsers?.(),
      },
      {
        id: 'nav-settings',
        label: 'Pengaturan Periode & Nominal Zakat',
        group: 'Navigasi',
        keywords: 'pengaturan nominal zakat tarif hijriah periode setting',
        icon: Settings,
        action: () => navigate('/pengaturan'),
      },
      {
        id: 'nav-public',
        label: 'Buka Ringkasan Publik (/ringkasan)',
        group: 'Navigasi',
        keywords: 'publik ringkasan jamaah transparansi',
        icon: Globe,
        action: () => navigate(publicPath),
      },
      {
        id: 'quick-uang',
        label: 'Catat Zakat Fitrah Uang',
        group: 'Aksi Cepat',
        keywords: 'fitrah uang tunai rp',
        icon: Banknote,
        action: () => navigate('/transaksi/baru?type=uang'),
      },
      {
        id: 'quick-beras',
        label: 'Catat Zakat Fitrah Beras',
        group: 'Aksi Cepat',
        keywords: 'fitrah beras liter',
        icon: Wheat,
        action: () => navigate('/transaksi/baru?type=beras'),
      },
      {
        id: 'quick-mal',
        label: 'Catat Zakat Mal',
        group: 'Aksi Cepat',
        keywords: 'mal harta zakat mal',
        icon: Coins,
        action: () => navigate('/transaksi/baru?type=mal'),
      },
    ];
    return list;
  }, [activeHijriYear, canManageUsers, navigate, onRestrictedUsers]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  const trimmedQuery = query.trim();
  const hasSearchFallback = trimmedQuery.length > 0;
  const totalOptions = filtered.length + (hasSearchFallback ? 1 : 0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    previousActiveRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const t = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(t);
      const prev = previousActiveRef.current;
      previousActiveRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const runSelection = (idx: number) => {
    if (idx < filtered.length) {
      const selected = filtered[idx];
      if (selected.restricted) {
        onClose();
        window.setTimeout(() => selected.action(), 0);
        return;
      }
      selected.action();
      onClose();
      return;
    }
    if (hasSearchFallback) {
      navigate(`/transaksi?q=${encodeURIComponent(trimmedQuery)}`);
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Tab') {
      const panel = panelRef.current;
      if (!panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
      if (focusables.length === 0) {
        e.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !panel.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !panel.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (totalOptions > 0) {
        setActiveIndex((prev) => (prev + 1) % totalOptions);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (totalOptions > 0) {
        setActiveIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      runSelection(activeIndex);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian Cepat & Navigasi"
      className="fixed inset-0 z-70 bg-[#1B2620]/40 flex items-start justify-center pt-[12vh] px-4 print:hidden"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        className="w-full max-w-lg bg-white border border-[#727F77] rounded-[2px] shadow-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2 px-3 h-9 border-b border-[#B8C1BB] bg-[#E6EAE6]">
          <Search className="w-3.5 h-3.5 text-[#44514A] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari menu, aksi cepat, atau ketik no. kwitansi / nama muzakki..."
            className="flex-1 text-[12px] text-[#1B2620] placeholder:text-[#55625B] bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pencarian cepat"
            className="p-1 rounded-[2px] text-[#44514A] hover:bg-[#D6DDD8] hover:text-[#1B2620] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto py-1">
          {filtered.map((item, idx) => {
            const Icon = item.icon;
            const isSelected = idx === activeIndex;
            const rowClasses = item.restricted
              ? isSelected
                ? 'bg-[#ECEFEC] text-[#55625B] cursor-not-allowed'
                : 'text-[#6D7A73] opacity-75 hover:bg-[#F7F9F7] cursor-not-allowed'
              : isSelected
              ? 'bg-[#E8F5EE] text-[#0D6431] cursor-pointer'
              : 'text-[#1B2620] hover:bg-[#F7F9F7] cursor-pointer';
            const iconClasses = item.restricted
              ? 'text-[#6D7A73]'
              : isSelected
              ? 'text-[#107E3E]'
              : 'text-[#55625B]';
            return (
              <button
                key={item.id}
                type="button"
                aria-disabled={item.restricted ? 'true' : undefined}
                aria-haspopup={item.restricted ? 'dialog' : undefined}
                aria-label={item.restricted ? `${item.label} (khusus Administrator)` : undefined}
                title={item.restricted ? 'Khusus Administrator' : undefined}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => runSelection(idx)}
                className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors ${rowClasses}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${iconClasses}`} />
                  <span className="text-[13px] font-medium truncate">{item.label}</span>
                </div>
                {item.restricted ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#6D7A73] shrink-0">
                    <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Khusus Administrator</span>
                  </span>
                ) : (
                  <span className="text-[11px] text-[#68736D] shrink-0">{item.group}</span>
                )}
              </button>
            );
          })}

          {hasSearchFallback && (
            <button
              type="button"
              onMouseEnter={() => setActiveIndex(filtered.length)}
              onClick={() => runSelection(filtered.length)}
              className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left border-t border-[#E5E9E5] mt-1 transition-colors cursor-pointer ${
                activeIndex === filtered.length
                  ? 'bg-[#E8F5EE] text-[#0D6431]'
                  : 'text-[#1B2620] hover:bg-[#F7F9F7]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Search className="w-4 h-4 text-[#107E3E] shrink-0" />
                <span className="text-[13px] font-medium truncate">
                  Cari transaksi &ldquo;<strong className="font-semibold">{trimmedQuery}</strong>&rdquo; di Riwayat
                </span>
              </div>
              <CornerDownLeft className="w-3.5 h-3.5 text-[#55625B] shrink-0" />
            </button>
          )}
        </div>

        <div className="px-3.5 py-2 bg-[#FAFAFA] border-t border-[#E5E9E5] flex items-center justify-between text-[11px] text-[#55625B]">
          <span>Gunakan tombol panah dan Enter untuk navigasi</span>
          <span>Esc untuk tutup</span>
        </div>
      </div>
    </div>
  );
}
