import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, UserCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { api, AuthUser } from '@/lib/api';
import { ORGANIZATION, ROLE_LABEL } from '@shared/constants';
import { ModalDialog } from '@/components/ModalDialog';

const loginSchema = z.object({
  username: z.string().min(1, 'Username wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as { idleLogout?: boolean; sessionExpired?: boolean } | null;
  const isIdleLogout = Boolean(locationState?.idleLogout);
  const isSessionExpired = Boolean(locationState?.sessionExpired);
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loggedInUser, setLoggedInUser] = useState<AuthUser | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    setErrorMsg(null);
    try {
      const res = await api.login(values);
      queryClient.setQueryData(['auth', 'me'], { user: res.user });
      setLoggedInUser(res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke sistem');
    }
  };

  const handleContinue = () => {
    navigate('/', { replace: true });
  };

  useEffect(() => {
    if (!loggedInUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        navigate('/', { replace: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [loggedInUser, navigate]);

  return (
    <div
      className="relative min-h-screen flex flex-col items-center justify-center p-4 bg-[#141A17] bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/walpaper-login.png')" }}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-b from-black/65 via-black/55 to-black/75"
      />
      <div className="relative z-10 w-full max-w-100 bg-white border border-[#9FA9A2] rounded-[2px] shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0F3D2E] border-b-2 border-[#A68232] flex items-center gap-3 text-white">
          <img
            src={ORGANIZATION.logoPath}
            alt={ORGANIZATION.logoAlt}
            className="w-9 h-9 object-contain brightness-0 invert shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
              {ORGANIZATION.shortName}
            </p>
            <h1 className="text-sm font-semibold text-white leading-snug">
              {ORGANIZATION.name}
            </h1>
            <p className="text-[11px] text-white/75">Sistem Manajemen Zakat</p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="p-6 space-y-4">
            {(isIdleLogout || isSessionExpired) && !errorMsg && (
              <div className="p-2.5 rounded-[2px] bg-[#F8FAF8] border border-[#B8C1BB] text-[#44514A] text-[12px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#1B2620]" />
                <span>
                  {isIdleLogout
                    ? 'Sesi Anda berakhir otomatis karena tidak ada aktivitas selama 10 menit. Silakan masuk kembali.'
                    : 'Sesi Anda telah berakhir. Silakan masuk kembali.'}
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="block text-[12px] font-semibold text-[#1B2620] mb-1.5">
                Username
              </label>
              <input
                id="login-username"
                type="text"
                autoComplete="username"
                placeholder="Masukkan username"
                {...register('username')}
                className="w-full h-9 px-3 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[13px] text-[#1B2620] placeholder:text-[#55625B]"
              />
              {errors.username && (
                <p className="text-[11.5px] text-[#A80000] mt-1">{errors.username.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[12px] font-semibold text-[#1B2620] mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan password"
                  {...register('password')}
                  className="w-full h-9 pl-3 pr-10 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[13px] text-[#1B2620] placeholder:text-[#55625B]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-[2px] text-[#55625B] hover:text-[#1B2620] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-[11.5px] text-[#A80000] mt-1">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-9 px-4 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[13px] font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Memverifikasi...' : 'Masuk'}
            </button>

            <p className="text-[11px] text-[#55625B] text-center pt-1">
              Belum memiliki akun? Hubungi <span className="font-semibold text-[#1B2620]">Administrator</span> untuk pembuatan akun.
            </p>
          </div>
        </form>
      </div>

      {/* Pop-up Konfirmasi Role setelah Login */}
      <ModalDialog
        open={Boolean(loggedInUser)}
        onClose={handleContinue}
        title="Login Berhasil"
        titleIcon={
          loggedInUser?.role === 'superadmin' ? (
            <ShieldCheck className="w-3.5 h-3.5 text-[#88DFAA] shrink-0" />
          ) : (
            <UserCheck className="w-3.5 h-3.5 text-[#88DFAA] shrink-0" />
          )
        }
        closeOnBackdrop={false}
        showCloseButton={false}
        maxWidthClass="max-w-sm"
      >
        {loggedInUser && (
          <>
            <div className="p-4 text-center space-y-2">
              <p className="text-[13px] text-[#44514A]">
                Anda masuk sebagai{' '}
                <span className="font-semibold text-[#107E3E]">
                  {ROLE_LABEL[loggedInUser.role]}
                </span>
              </p>
              <p className="text-[12px] text-[#55625B]">
                {loggedInUser.fullName} ({loggedInUser.username})
              </p>
              {loggedInUser.role === 'demo' && (
                <p className="text-[11.5px] text-[#44514A] bg-[#F8FAF8] border border-[#B8C1BB] rounded-[2px] px-3 py-2 mt-2 leading-relaxed">
                  Akun Demo hanya mensimulasikan <strong>tampilan</strong> menu Administrator menggunakan data simulasi terpisah di perangkat Anda. Akun ini tidak dapat membaca maupun mengubah data asli masjid.
                </p>
              )}
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2.5">
              <button
                type="button"
                data-autofocus
                onClick={handleContinue}
                className="w-full h-8 px-4 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold transition-colors cursor-pointer"
              >
                Lanjut ke Dashboard
              </button>
            </div>
          </>
        )}
      </ModalDialog>

      <footer className="relative z-10 mt-8 text-center text-[11px] sm:text-xs text-white/90 drop-shadow-sm space-y-0.5">
        <p>&copy; {new Date().getFullYear()} | Panitia Pengelola ZIS {ORGANIZATION.name}</p>
        <p className="text-[10px] sm:text-[11px] text-white/75">
          Dikembangkan oleh {ORGANIZATION.youthOrg}
        </p>
      </footer>
    </div>
  );
}
