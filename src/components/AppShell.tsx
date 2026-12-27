import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  PlusCircle,
  History,
  Users,
  Settings,
  LogOut,
  Search,
  ExternalLink,
  AlertCircle,
  Menu,
  X,
  ChevronDown,
  ChevronRight,
  Folder,
  Globe,
  RefreshCw,
  MapPin,
  Info,
  Lock,
} from 'lucide-react';
import { api, AuthUser } from '@/lib/api';
import { cn, formatHijriDate, formatLiter, formatRupiah } from '@/lib/utils';
import { ORGANIZATION, ROLE_LABEL } from '@shared/constants';
import { PrayerCountdown } from '@/components/PrayerCountdown';
import { CommandPalette } from '@/components/CommandPalette';
import { ModalDialog } from '@/components/ModalDialog';

const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const IDLE_CHECK_INTERVAL_MS = 15 * 1000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'] as const;

interface AppShellProps {
  user: AuthUser;
  children: React.ReactNode;
}

function getModuleBreadcrumb(pathname: string): string {
  if (pathname === '/') return 'Operasional ZIS / Dashboard';
  if (pathname === '/transaksi/baru') return 'Operasional ZIS / Catat Zakat';
  if (pathname === '/transaksi') return 'Operasional ZIS / Riwayat Transaksi';
  if (pathname.startsWith('/transaksi/')) return 'Operasional ZIS / Detail Transaksi';
  if (pathname === '/pengguna') return 'Tata Kelola & Master / Manajemen User';
  if (pathname === '/pengaturan') return 'Tata Kelola & Master / Pengaturan Zakat';
  return 'Operasional ZIS';
}

export function AppShell({ user, children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [adminOnlyDialogOpen, setAdminOnlyDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [opsOpen, setOpsOpen] = useState(true);
  const [adminOpen, setAdminOpen] = useState(true);
  const [publicOpen, setPublicOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const lastActivityRef = useRef(Date.now());
  const idleTriggeredRef = useRef(false);
  const refreshTimerRef = useRef<number | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const { data: settingsData } = useQuery({
    queryKey: ['settings'],
    queryFn: api.getSettings,
    enabled: !loggingOut,
  });

  const { data: prayerData } = useQuery({
    queryKey: ['prayer-times'],
    queryFn: api.getPrayerTimes,
    staleTime: 1000 * 60 * 30,
    enabled: !loggingOut,
  });

  const [dualDate, setDualDate] = useState<{ gregorian: string; hijri: string } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
          return;
        }
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const focusTimer = window.setTimeout(() => {
      const drawer = mobileDrawerRef.current;
      const firstFocusable = drawer?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }, 0);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMobileOpen(false);
        return;
      }
      if (e.key !== 'Tab') return;
      const drawer = mobileDrawerRef.current;
      if (!drawer) return;
      const focusables = Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null || el.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !drawer.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !drawer.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      if (mobileMenuBtnRef.current?.isConnected) {
        mobileMenuBtnRef.current.focus();
      }
    };
  }, [mobileOpen]);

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

      const hijri = formatHijriDate(now, prayerData?.timings?.Maghrib);
      setDualDate({ gregorian, hijri });
    };
    updateDate();
    const timer = setInterval(updateDate, 60000);
    return () => clearInterval(timer);
  }, [prayerData]);

  const performLogout = useCallback(
    async (isIdle = false) => {
      setLogoutError(null);
      setLoggingOut(true);
      try {
        await queryClient.cancelQueries();
        await api.logout();
        queryClient.clear();
        navigate('/login', {
          replace: true,
          state: isIdle ? { idleLogout: true } : undefined,
        });
      } catch {
        idleTriggeredRef.current = false;
        setLoggingOut(false);
        setLogoutError(
          isIdle
            ? 'Sesi tidak aktif selama 10 menit, namun gagal logout karena koneksi bermasalah. Silakan coba lagi.'
            : 'Gagal keluar karena koneksi bermasalah. Pastikan internet aktif lalu coba lagi.'
        );
        if (isIdle) {
          setLogoutConfirmOpen(true);
        }
      }
    },
    [navigate, queryClient]
  );

  const handleLogout = () => {
    void performLogout(false);
  };

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    try {
      await queryClient.invalidateQueries();
    } finally {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = window.setTimeout(() => {
        setRefreshing(false);
        refreshTimerRef.current = null;
      }, 300);
    }
  };

  useEffect(() => {
    const updateActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const checkIdle = () => {
      if (idleTriggeredRef.current || loggingOut) return;
      if (Date.now() - lastActivityRef.current >= IDLE_TIMEOUT_MS) {
        idleTriggeredRef.current = true;
        void performLogout(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    ACTIVITY_EVENTS.forEach((eventName) => {
      window.addEventListener(eventName, updateActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', onVisibilityChange);
    const intervalId = window.setInterval(checkIdle, IDLE_CHECK_INTERVAL_MS);

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => {
        window.removeEventListener(eventName, updateActivity);
      });
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [loggingOut, performLogout]);

  const canManageUsers = user.role === 'superadmin' || user.role === 'demo';
  const activeSetting = settingsData?.setting ?? null;
  const activeHijriYear = activeSetting?.hijriYear || 'Belum diatur';
  const publicUrl = `/ringkasan${
    activeSetting?.hijriYear ? `?periode=${encodeURIComponent(activeSetting.hijriYear)}` : ''
  }${user.role === 'demo' ? `${activeSetting?.hijriYear ? '&' : '?'}mode=demo` : ''}`;

  const opsItems: {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    restricted?: boolean;
  }[] = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/transaksi/baru', label: 'Catat Zakat', icon: PlusCircle },
    { to: '/transaksi', label: 'Riwayat Transaksi', icon: History, end: true },
  ];

  const adminItems: {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    restricted?: boolean;
  }[] = [
    { to: '/pengguna', label: 'Manajemen User', icon: Users, restricted: !canManageUsers },
    { to: '/pengaturan', label: 'Pengaturan Zakat', icon: Settings },
  ];

  const handleRestrictedUserMenu = (closeSource?: () => void) => {
    if (closeSource) {
      closeSource();
      window.setTimeout(() => setAdminOnlyDialogOpen(true), 0);
      return;
    }
    setAdminOnlyDialogOpen(true);
  };

  const toolbarItems = [...opsItems, ...adminItems];

  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'U';

  const renderTree = (onNavigate?: () => void) => (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="h-7 px-3 bg-[#E1E5E1] border-b border-[#B8C1BB] flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[#1B2620] shrink-0">
        <span>Navigasi Utama</span>
      </div>

      <nav className="flex-1 overflow-y-auto p-2 space-y-2 text-[12px]" aria-label="Main Menu Tree">
        {/* Group 1: Operasional ZIS */}
        <div>
          <button
            type="button"
            onClick={() => setOpsOpen((v) => !v)}
            className="w-full flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-[#1B2620] hover:bg-[#E5E9E5] rounded-[2px] cursor-pointer"
          >
            {opsOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
            <Folder className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
            <span className="truncate">Operasional ZIS</span>
          </button>
          {opsOpen && (
            <div className="mt-0.5 pl-3 space-y-0.5">
              {opsItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2 px-2 py-1 rounded-[2px] text-[12px] border transition-colors',
                        isActive
                          ? 'bg-[#D1EDE0] border-[#5EA87E] text-[#0B4D26] font-semibold'
                          : 'border-transparent text-[#1B2620] hover:bg-[#E5E9E5]'
                      )
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}
        </div>

        {/* Group 2: Tata Kelola & Master */}
        <div>
          <button
            type="button"
            onClick={() => setAdminOpen((v) => !v)}
            className="w-full flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-[#1B2620] hover:bg-[#E5E9E5] rounded-[2px] cursor-pointer"
          >
            {adminOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
            <Folder className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
            <span className="truncate">Tata Kelola &amp; Master</span>
          </button>
          {adminOpen && (
            <div className="mt-0.5 pl-3 space-y-0.5">
              {adminItems.map((item) => {
                const Icon = item.icon;
                if (item.restricted) {
                  return (
                    <button
                      key={item.to}
                      type="button"
                      aria-disabled="true"
                      aria-haspopup="dialog"
                      aria-label={`${item.label} (khusus Administrator)`}
                      title="Khusus Administrator"
                      onClick={() => handleRestrictedUserMenu(onNavigate)}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-[2px] text-[12px] border border-transparent text-[#6D7A73] opacity-75 hover:bg-[#E5E9E5]/70 cursor-not-allowed text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <Lock className="w-3 h-3 shrink-0 text-[#6D7A73]" aria-hidden="true" />
                    </button>
                  );
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2 px-2 py-1 rounded-[2px] text-[12px] border transition-colors',
                        isActive
                          ? 'bg-[#D1EDE0] border-[#5EA87E] text-[#0B4D26] font-semibold'
                          : 'border-transparent text-[#1B2620] hover:bg-[#E5E9E5]'
                      )
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}
        </div>

        {/* Group 3: Transparansi Publik */}
        <div>
          <button
            type="button"
            onClick={() => setPublicOpen((v) => !v)}
            className="w-full flex items-center gap-1.5 px-1.5 py-1 text-[11px] font-semibold text-[#1B2620] hover:bg-[#E5E9E5] rounded-[2px] cursor-pointer"
          >
            {publicOpen ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
            <Folder className="w-3.5 h-3.5 text-[#A68232] shrink-0" />
            <span className="truncate">Transparansi Publik</span>
          </button>
          {publicOpen && (
            <div className="mt-0.5 pl-3 space-y-0.5">
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onNavigate}
                className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-[2px] text-[12px] text-[#0F5A36] hover:text-[#0B4227] hover:bg-[#E5E9E5]"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ringkasan Publik</span>
                </span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>
          )}
        </div>
      </nav>

      {/* Parameter Sistem Pinned Box */}
      <div className="bg-[#E8ECE8] border-t border-[#B8C1BB] px-3 py-2 text-[11px] space-y-1 shrink-0">
        <div className="font-semibold uppercase tracking-wide text-[#44514A] text-[10px]">
          Parameter Sistem
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#55625B]">Periode Aktif</span>
          <span className="font-semibold text-[#1B2620] tabular-nums">{activeHijriYear}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#55625B]">Nominal Zakat Uang / Jiwa</span>
          <span className="font-semibold text-[#1B2620] tabular-nums">
            {activeSetting ? formatRupiah(activeSetting.moneyPerMuzakki) : '-'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#55625B]">Nominal Zakat Beras / Jiwa</span>
          <span className="font-semibold text-[#1B2620] tabular-nums">
            {activeSetting ? formatLiter(activeSetting.ricePerMuzakki) : '-'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#55625B]">Peran Aktif</span>
          <span
            className={cn(
              'font-semibold',
              user.role === 'demo' ? 'text-[#9A6B00]' : 'text-[#1B2620]'
            )}
          >
            {ROLE_LABEL[user.role]}
          </span>
        </div>
      </div>

      {/* Mosque Address */}
      <a
        href={ORGANIZATION.mapsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block px-3 py-2 border-t border-[#C2CBC5] text-[10.5px] text-[#55625B] hover:bg-[#E5E9E5] shrink-0"
      >
        <div className="flex items-start gap-1.5 font-semibold text-[#1B2620]">
          <MapPin className="w-3 h-3 text-[#107E3E] shrink-0 mt-0.5" />
          <span className="leading-snug">
            Masjid Jami&apos;{' '}
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              Hidayaturrahmah
              <ExternalLink className="w-2.5 h-2.5 text-[#55625B] shrink-0" />
            </span>
          </span>
        </div>
        <p className="pl-4.5 mt-0.5 leading-snug text-[#55625B]">{ORGANIZATION.address}</p>
      </a>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#E2E6E3] text-[#1B2620]">
      {/* Zone 1: Top Global Shell Bar */}
      <header className="sticky top-0 z-40 print:hidden">
        <div className="h-[48px] bg-[#0F3D2E] border-b-2 border-[#B89246] text-white px-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1 rounded-[2px] text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Buka navigasi"
            >
              <Menu className="w-4 h-4" />
            </button>
            <img
              src={ORGANIZATION.logoPath}
              alt={ORGANIZATION.logoAlt}
              className="h-[26px] w-auto object-contain brightness-0 invert shrink-0"
            />
            <span className="font-semibold text-[13px] tracking-tight text-white whitespace-nowrap">
              {ORGANIZATION.shortName}
            </span>
            <span className="hidden md:inline text-[11.5px] text-white/70 truncate">
              | {getModuleBreadcrumb(location.pathname)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="hidden md:flex items-center justify-between gap-2 h-7 w-[240px] bg-white/12 hover:bg-white/18 border border-white/22 rounded-[2px] px-2 text-[11.5px] text-white/85 cursor-pointer"
              aria-label="Cari menu, kwitansi, atau nama muzakki (Ctrl+K)"
            >
              <span className="truncate">Cari menu, kwitansi, nama...</span>
              <span className="inline-flex items-center gap-1.5 shrink-0">
                <Search className="w-3 h-3 text-white/80 shrink-0" />
                <kbd className="px-1 py-0.5 rounded-[2px] bg-white/15 border border-white/25 text-[10px] font-mono font-semibold text-white/90 leading-none">
                  Ctrl+K
                </kbd>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="md:hidden p-1 rounded-[2px] text-white/85 hover:bg-white/15 cursor-pointer"
              aria-label="Cari menu atau kwitansi"
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            <span className="hidden xl:inline border-l border-white/18 pl-2.5 text-[11.5px] text-white/85 tabular-nums whitespace-nowrap">
              Periode Aktif: <strong className="font-semibold text-white">{activeHijriYear}</strong>
            </span>

            {prayerData?.timings && (
              <div className="hidden lg:flex items-center border-l border-white/18 pl-2.5">
                <PrayerCountdown timings={prayerData.timings} variant="shell" />
              </div>
            )}

            <div className="hidden sm:flex items-center gap-1.5 border-l border-white/18 pl-2.5">
              <div className="w-[22px] h-[22px] rounded-[2px] bg-white/15 border border-white/25 text-white text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <span
                title={user.fullName}
                className="text-[11.5px] font-semibold text-white max-w-[130px] xl:max-w-[220px] 2xl:max-w-none truncate"
              >
                {user.fullName}
              </span>
              <span className="hidden md:inline text-[11px] text-white/70">
                ({ROLE_LABEL[user.role]})
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setLogoutError(null);
                setLogoutConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] border border-white/20 bg-white/10 hover:bg-white/18 text-[11.5px] font-medium text-white cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>

        {/* Zone 2: Command Toolbar Strip */}
        <div className="hidden md:flex h-[34px] bg-[#EBEEEB] border-b border-[#B8C1BB] px-2 items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {toolbarItems.map((item, idx) => {
              const Icon = item.icon;
              if (item.restricted) {
                return (
                  <React.Fragment key={item.to}>
                    {idx > 0 && <span aria-hidden="true" className="h-4 w-px bg-[#C2CBC5] mx-0.5 shrink-0" />}
                    <button
                      type="button"
                      aria-disabled="true"
                      aria-haspopup="dialog"
                      aria-label={`${item.label} (khusus Administrator)`}
                      title="Khusus Administrator"
                      onClick={() => handleRestrictedUserMenu()}
                      className="inline-flex items-center gap-1.5 h-[24px] px-2 text-[11.5px] rounded-[2px] border border-transparent text-[#6D7A73] opacity-75 hover:bg-[#E1E5E1]/70 whitespace-nowrap cursor-not-allowed"
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.label}</span>
                      <Lock className="w-3 h-3 shrink-0 text-[#6D7A73]" aria-hidden="true" />
                    </button>
                  </React.Fragment>
                );
              }
              return (
                <React.Fragment key={item.to}>
                  {idx > 0 && <span aria-hidden="true" className="h-4 w-px bg-[#C2CBC5] mx-0.5 shrink-0" />}
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'inline-flex items-center gap-1.5 h-[24px] px-2 text-[11.5px] rounded-[2px] border whitespace-nowrap transition-colors',
                        isActive
                          ? 'bg-[#D1EDE0] border-[#5EA87E] text-[#0B4D26] font-semibold'
                          : 'border-transparent text-[#1B2620] hover:bg-[#E1E5E1] hover:border-[#B8C1BB]'
                      )
                    }
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                </React.Fragment>
              );
            })}
            <span aria-hidden="true" className="h-4 w-px bg-[#C2CBC5] mx-0.5 shrink-0" />
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-[24px] px-2 text-[11.5px] rounded-[2px] border border-transparent text-[#0F5A36] hover:text-[#0B4227] hover:bg-[#E1E5E1] hover:border-[#B8C1BB] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span>Ringkasan Publik</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dualDate && (
              <span className="hidden xl:inline text-[11px] text-[#44514A] tabular-nums whitespace-nowrap">
                {dualDate.gregorian} &middot; {dualDate.hijri}
              </span>
            )}
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="inline-flex items-center gap-1 h-[24px] px-2 rounded-[2px] bg-[#EFF2EF] hover:bg-[#E1E6E2] border border-[#97A29B] text-[11.5px] font-medium text-[#1B2620] cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Muat Ulang</span>
            </button>
          </div>
        </div>
      </header>

      {/* Body: Left Explorer + Workspace */}
      <div className="flex-1 flex min-h-0">
        {/* Zone 3: Desktop Left Object Explorer */}
        <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-[82px] lg:self-start lg:h-[calc(100vh-106px)] overflow-hidden w-[224px] shrink-0 bg-[#EFF2EF] border-r border-[#B8C1BB] print:hidden">
          {renderTree()}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="fixed inset-0 z-50 lg:hidden print:hidden"
          >
            <div className="fixed inset-0 bg-[#1B2620]/45" onClick={() => setMobileOpen(false)} />
            <aside
              ref={mobileDrawerRef}
              className="fixed inset-y-0 left-0 w-[248px] bg-[#EFF2EF] border-r border-[#B8C1BB] flex flex-col z-10 shadow-xl"
            >
              <div className="h-[48px] bg-[#0F3D2E] border-b-2 border-[#B89246] px-3 flex items-center justify-between text-white shrink-0">
                <span className="text-[12.5px] font-semibold">{ORGANIZATION.shortName}</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="p-1 rounded-[2px] text-white/80 hover:bg-white/15 cursor-pointer"
                  aria-label="Tutup menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderTree(() => setMobileOpen(false))}
            </aside>
          </div>
        )}

        {/* Workspace */}
        <main className="flex-1 min-w-0 p-2.5 sm:p-3 print:p-0">
          {user.role === 'demo' && (
            <div
              role="status"
              className="mb-2.5 bg-[#FBE39E] border border-[#C49420] rounded-[2px] text-[#4A3200] text-[11.5px] px-3 py-1.5 flex items-center gap-2 font-semibold print:hidden"
            >
              <Info className="w-3.5 h-3.5 shrink-0" />
              <span>
                MODE DEMO AKTIF &mdash; Data simulasi lokal. Perubahan data yang dilakukan di sini tidak akan memengaruhi data asli milik masjid.
              </span>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Zone 4: Bottom System Status Bar */}
      <footer className="h-6 sticky bottom-0 z-30 border-t border-[#B8C1BB] bg-[#E6EAE6] text-[#0F3D2E] px-3 flex items-center justify-between gap-2 text-[11px] print:hidden">
        <div className="truncate">
          <span className="inline-flex items-center gap-2">
            <span>&copy; {new Date().getFullYear()} | Panitia ZIS {ORGANIZATION.name}</span>
            <span className="hidden sm:inline">&middot;</span>
            <span className="hidden sm:inline">Dikembangkan oleh {ORGANIZATION.youthOrg}</span>
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-2 whitespace-nowrap tabular-nums shrink-0">
          <span>Periode Aktif: {activeHijriYear}</span>
          <span>&middot;</span>
          <span>Role: {ROLE_LABEL[user.role]}</span>
        </div>
      </footer>

      {/* Command Palette (Ctrl+K / /) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        canManageUsers={canManageUsers}
        onRestrictedUsers={() => handleRestrictedUserMenu()}
        activeHijriYear={settingsData?.setting?.hijriYear}
      />

      {/* Modal Akses Dibatasi (Khusus Administrator) */}
      <ModalDialog
        open={adminOnlyDialogOpen}
        onClose={() => setAdminOnlyDialogOpen(false)}
        title="Akses Dibatasi"
        titleIcon={<Lock className="w-3.5 h-3.5 text-[#FBE39E] shrink-0" />}
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 flex items-start gap-3">
          <div className="w-8 h-8 rounded-[2px] bg-[#F2F5F2] border border-[#D6DDD8] flex items-center justify-center shrink-0 mt-0.5">
            <Lock className="w-4 h-4 text-[#6D7A73]" aria-hidden="true" />
          </div>
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Fitur <strong className="font-semibold text-[#1B2620]">Manajemen User</strong> hanya dapat diakses oleh{' '}
            <strong className="font-semibold text-[#1B2620]">Administrator</strong>. Silakan hubungi Administrator apabila Anda memerlukan pengelolaan akun atau hak akses.
          </p>
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end">
          <button
            type="button"
            data-autofocus
            onClick={() => setAdminOnlyDialogOpen(false)}
            className="h-7 px-3 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </ModalDialog>

      {/* Modal Konfirmasi Logout */}
      <ModalDialog
        open={logoutConfirmOpen}
        onClose={() => {
          setLogoutError(null);
          setLogoutConfirmOpen(false);
        }}
        title="Konfirmasi Logout"
        busy={loggingOut}
        maxWidthClass="max-w-sm"
      >
        <div className="p-4 space-y-3">
          <p className="text-[12px] text-[#44514A]">
            Apakah Anda yakin ingin keluar dari sistem?
          </p>
          {logoutError && (
            <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{logoutError}</span>
            </div>
          )}
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => {
              setLogoutError(null);
              setLogoutConfirmOpen(false);
            }}
            className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="h-7 px-3 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {loggingOut ? 'Keluar...' : 'Yakin'}
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
