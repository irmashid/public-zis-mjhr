import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, RefreshCw, ShieldAlert } from 'lucide-react';
import { api, ApiError, AuthUser, clearStepUpToken, registerStepUpHandler } from '@/lib/api';
import { AppShell } from '@/components/AppShell';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { StepUpDialog } from '@/components/StepUpDialog';
import { ToastProvider } from '@/components/MessageToast';

const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const PublicDashboardPage = lazy(() =>
  import('@/pages/PublicDashboardPage').then((m) => ({ default: m.PublicDashboardPage }))
);
const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const TransactionFormPage = lazy(() =>
  import('@/pages/TransactionFormPage').then((m) => ({ default: m.TransactionFormPage }))
);
const TransactionsPage = lazy(() =>
  import('@/pages/TransactionsPage').then((m) => ({ default: m.TransactionsPage }))
);
const TransactionDetailPage = lazy(() =>
  import('@/pages/TransactionDetailPage').then((m) => ({ default: m.TransactionDetailPage }))
);
const UsersPage = lazy(() =>
  import('@/pages/UsersPage').then((m) => ({ default: m.UsersPage }))
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

let onUnauthorizedCallback: (() => void) | null = null;

export function handleGlobalApiError(error: unknown, isAuthMeQuery = false) {
  if (
    typeof window !== 'undefined' &&
    (window.location.pathname === '/ringkasan' || window.location.pathname === '/login')
  ) {
    return;
  }
  if (isAuthMeQuery) return;
  if (error instanceof ApiError && error.status === 401) {
    clearStepUpToken();
    queryClient.clear();
    onUnauthorizedCallback?.();
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      const isAuthMe = query.queryKey[0] === 'auth' && query.queryKey[1] === 'me';
      handleGlobalApiError(error, isAuthMe);
    },
  }),
  mutationCache: new MutationCache({
    onError: (error) => {
      handleGlobalApiError(error, false);
    },
  }),
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

function UnauthorizedRedirectBridge() {
  const navigate = useNavigate();

  useEffect(() => {
    onUnauthorizedCallback = () => {
      const path = window.location.pathname;
      if (path !== '/login' && path !== '/ringkasan') {
        navigate('/login', { replace: true, state: { sessionExpired: true } });
      }
    };
    return () => {
      onUnauthorizedCallback = null;
    };
  }, [navigate]);

  return null;
}

function PageFallback({ label = 'Memuat halaman...' }: { label?: string }) {
  return (
    <div className="min-h-60 flex items-center justify-center text-sm text-[#44514A]">
      {label}
    </div>
  );
}

function AdminOnlyNotice() {
  return (
    <div className="max-w-lg mx-auto my-8 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
      <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center gap-2">
        <ShieldAlert className="w-3.5 h-3.5 text-[#FBE39E] shrink-0" />
        <h1 className="text-[12.5px] font-semibold text-white">
          Halaman Khusus Administrator
        </h1>
      </div>
      <div className="p-5 text-center space-y-3">
        <p className="text-[12px] text-[#44514A] leading-relaxed">
          Menu Manajemen User hanya dapat diakses oleh akun <span className="font-semibold text-[#1B2620]">Administrator</span>. Akun Petugas tidak memiliki izin untuk membuka halaman ini.
        </p>
        <div>
          <Link
            to="/"
            className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

function canAccessUserManagement(user: AuthUser): boolean {
  return user.role === 'superadmin' || user.role === 'demo';
}

function ProtectedRoutes() {
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const stepUpResolversRef = useRef<Array<(token: string | null) => void>>([]);
  const stepUpInFlightRef = useRef<Promise<string | null> | null>(null);

  const settleStepUp = useCallback((token: string | null) => {
    setStepUpOpen(false);
    stepUpInFlightRef.current = null;
    const resolvers = stepUpResolversRef.current;
    stepUpResolversRef.current = [];
    for (const resolve of resolvers) {
      resolve(token);
    }
  }, []);

  useEffect(() => {
    registerStepUpHandler(() => {
      if (!stepUpInFlightRef.current) {
        stepUpInFlightRef.current = new Promise<string | null>((resolve) => {
          stepUpResolversRef.current.push(resolve);
          setStepUpOpen(true);
        });
      }
      return stepUpInFlightRef.current;
    });
    return () => {
      registerStepUpHandler(null);
      clearStepUpToken();
      settleStepUp(null);
    };
  }, [settleStepUp]);

  const handleStepUpSuccess = useCallback(
    (token: string) => {
      settleStepUp(token);
    },
    [settleStepUp]
  );

  const handleStepUpCancel = useCallback(() => {
    settleStepUp(null);
  }, [settleStepUp]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: api.me,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#E2E6E3] flex items-center justify-center text-xs text-[#44514A]">
        Memuat sesi...
      </div>
    );
  }

  if (isError) {
    if (error instanceof ApiError && error.status === 401) {
      return <Navigate to="/login" replace />;
    }
    return (
      <div className="min-h-screen bg-[#E2E6E3] flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white border border-[#727F77] rounded-[2px] shadow-lg overflow-hidden text-center">
          <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center justify-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[#FBE39E]" />
            <h1 className="text-[12.5px] font-semibold text-white">
              Gagal Terhubung ke Server
            </h1>
          </div>
          <div className="p-5 space-y-4">
            <p className="text-[12px] text-[#44514A]">
              {error instanceof Error
                ? error.message
                : 'Koneksi sedang bermasalah. Silakan periksa jaringan Anda.'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center justify-center gap-2 w-full h-8 px-4 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Lagi</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!data?.user) {
    return <Navigate to="/login" replace />;
  }

  const user = data.user;

  return (
    <AppShell user={user}>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/transaksi/baru" element={<TransactionFormPage />} />
          <Route path="/transaksi" element={<TransactionsPage />} />
          <Route path="/transaksi/:id" element={<TransactionDetailPage user={user} />} />
          <Route
            path="/pengguna"
            element={
              canAccessUserManagement(user) ? <UsersPage user={user} /> : <AdminOnlyNotice />
            }
          />
          <Route path="/pengaturan" element={<SettingsPage user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <StepUpDialog
        open={stepUpOpen}
        onSuccess={handleStepUpSuccess}
        onCancel={handleStepUpCancel}
      />
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <BrowserRouter>
          <UnauthorizedRedirectBridge />
          <ErrorBoundary>
            <Suspense
              fallback={
                <div className="min-h-screen bg-[#E2E6E3] flex items-center justify-center text-xs text-[#44514A]">
                  Memuat aplikasi...
                </div>
              }
            >
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/ringkasan" element={<PublicDashboardPage />} />
                <Route path="/*" element={<ProtectedRoutes />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
