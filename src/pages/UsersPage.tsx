import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Trash2, AlertCircle, CheckCircle2, Eye, Edit2, KeyRound, ChevronLeft, ChevronRight, Search, RotateCcw } from 'lucide-react';
import { api, AuthUser, UserRole } from '@/lib/api';
import { LIMITS, ROLE_LABEL, isProtectedUsername } from '@shared/constants';
import { ModalDialog } from '@/components/ModalDialog';

interface UsersPageProps {
  user: AuthUser;
}

export function UsersPage({ user }: UsersPageProps) {
  const queryClient = useQueryClient();
  const isSuperadmin = user.role === 'superadmin' || user.role === 'demo';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['users'],
    queryFn: api.getUsers,
    enabled: isSuperadmin,
  });

  const [showAdd, setShowAdd] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<UserRole>('petugas');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailUser, setDetailUser] = useState<AuthUser | null>(null);
  const [editUser, setEditUser] = useState<AuthUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editCurrentPassword, setEditCurrentPassword] = useState('');
  const [confirmEditOpen, setConfirmEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [passwordTargetUser, setPasswordTargetUser] = useState<AuthUser | null>(null);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [pendingRoleChange, setPendingRoleChange] = useState<{
    targetUser: AuthUser;
    newRole: UserRole;
  } | null>(null);
  const [updatingRole, setUpdatingRole] = useState(false);
  const [roleChangeError, setRoleChangeError] = useState<string | null>(null);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<AuthUser | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);
  const [successPopup, setSuccessPopup] = useState<{ title: string; message: string } | null>(null);
  const [accessDeniedOpen, setAccessDeniedOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const PAGE_SIZE = 15;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const createdName = fullName.trim();
      await api.createUser({ username, password, fullName, role });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setShowAdd(false);
      setUsername('');
      setPassword('');
      setFullName('');
      setRole('petugas');
      setSuccessPopup({
        title: 'Pengguna Ditambahkan',
        message: `Akun ${createdName} berhasil dibuat dan siap digunakan.`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah pengguna');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (u: AuthUser) => {
    setEditUser(u);
    setEditFullName(u.fullName);
    setEditUsername(u.username);
    setEditPassword('');
    setEditCurrentPassword('');
    setEditError(null);
    setConfirmEditOpen(false);
  };

  const openChangePasswordModal = (u: AuthUser) => {
    setPasswordTargetUser(u);
    setCurrentPasswordInput('');
    setNewPasswordInput('');
    setConfirmNewPasswordInput('');
    setPasswordError(null);
  };

  const handleChangeProtectedPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTargetUser) return;
    setPasswordError(null);

    if (newPasswordInput.length < LIMITS.passwordMinLength) {
      setPasswordError(`Password baru minimal ${LIMITS.passwordMinLength} karakter.`);
      return;
    }
    if (newPasswordInput !== confirmNewPasswordInput) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      await api.updateUser(passwordTargetUser.id, {
        username: passwordTargetUser.username,
        fullName: passwordTargetUser.fullName,
        currentPassword: currentPasswordInput,
        password: newPasswordInput,
      });
      setPasswordTargetUser(null);
      setSuccessPopup({
        title: 'Password Berhasil Diperbarui',
        message:
          `Password akun ${passwordTargetUser.username} telah diganti. Seluruh sesi login di perangkat lain telah dicabut secara otomatis.`,
      });
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Gagal mengganti password');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleConfirmEdit = async () => {
    if (!editUser) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.updateUser(editUser.id, {
        fullName: editFullName.trim(),
        username: editUsername.trim(),
        ...(editPassword
          ? { password: editPassword, currentPassword: editCurrentPassword }
          : {}),
      });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      const updatedName = editFullName.trim();
      setConfirmEditOpen(false);
      setEditUser(null);
      setSuccessPopup({
        title: 'Data Akun Diperbarui',
        message: `Data akun untuk ${updatedName} berhasil disimpan.`,
      });
    } catch (err) {
      setConfirmEditOpen(false);
      setEditError(err instanceof Error ? err.message : 'Gagal memperbarui akun');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;
    setUpdatingRole(true);
    setRoleChangeError(null);
    try {
      await api.updateUserRole(pendingRoleChange.targetUser.id, pendingRoleChange.newRole);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      const roleLabel = ROLE_LABEL[pendingRoleChange.newRole];
      const targetName = pendingRoleChange.targetUser.fullName;
      setPendingRoleChange(null);
      setSuccessPopup({
        title: 'Role Berhasil Diperbarui',
        message: `Role untuk ${targetName} telah diubah menjadi ${roleLabel}.`,
      });
    } catch (err) {
      setRoleChangeError(err instanceof Error ? err.message : 'Gagal mengubah role');
    } finally {
      setUpdatingRole(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteUser) return;
    setDeletingUser(true);
    setDeleteUserError(null);
    try {
      await api.deleteUser(pendingDeleteUser.id);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      const deletedName = pendingDeleteUser.fullName;
      setPendingDeleteUser(null);
      setSuccessPopup({
        title: 'Pengguna Dihapus',
        message: `Akun ${deletedName} telah berhasil dihapus.`,
      });
    } catch (err) {
      setDeleteUserError(err instanceof Error ? err.message : 'Gagal menghapus pengguna');
    } finally {
      setDeletingUser(false);
    }
  };

  const users = data?.users || [];
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchQuery =
      !normalizedSearch ||
      u.fullName.toLowerCase().includes(normalizedSearch) ||
      u.username.toLowerCase().includes(normalizedSearch);
    return matchRole && matchQuery;
  });
  const sortedUsers = [...filteredUsers].sort((a, b) => b.id - a.id);
  const totalUserSlides = Math.max(1, Math.ceil(sortedUsers.length / PAGE_SIZE));
  const safeUserSlide = Math.min(currentSlide, totalUserSlides);
  const paginatedUsers = sortedUsers.slice(
    (safeUserSlide - 1) * PAGE_SIZE,
    safeUserSlide * PAGE_SIZE
  );

  if (!isSuperadmin) {
    return (
      <div className="max-w-lg mx-auto my-8 bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        <div className="px-3.5 h-8 bg-[#0F3D2E] text-white flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 text-[#FBE39E] shrink-0" />
          <h1 className="text-[12.5px] font-semibold text-white">Halaman Khusus Administrator</h1>
        </div>
        <div className="p-5 text-center">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Menu Manajemen User hanya dapat diakses oleh akun{' '}
            <span className="font-semibold text-[#1B2620]">Administrator</span>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="bg-white border border-[#9FA9A2] rounded-[2px] overflow-hidden">
        {/* Window Title Bar */}
        <div className="h-8 bg-[#E6EAE6] border-b border-[#B8C1BB] px-3 flex items-center justify-between gap-2">
          <h1 className="text-[13px] font-semibold text-[#1B2620]">
            Manajemen User &amp; Hak Akses ({filteredUsers.length})
          </h1>
          {isSuperadmin && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setShowAdd(true);
              }}
              className="inline-flex items-center gap-1 h-6 px-2.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[11.5px] font-semibold cursor-pointer shrink-0"
            >
              <UserPlus className="w-3 h-3" />
              <span>Tambah Pengguna</span>
            </button>
          )}
        </div>

        {/* Filter Bar Horizontal */}
        <div className="p-2.5 bg-[#F8FAF8] border-b border-[#B8C1BB] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-[#55625B] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="user-search"
              type="text"
              aria-label="Cari nama atau username pengguna"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentSlide(1);
              }}
              placeholder="Cari nama atau username..."
              className="w-full h-7 pl-7 pr-2 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <label htmlFor="user-role-filter" className="text-[11.5px] font-semibold text-[#1B2620]">
              Role:
            </label>
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | UserRole);
                setCurrentSlide(1);
              }}
              aria-label="Filter berdasarkan role pengguna"
              className="h-7 px-2 rounded-[2px] border border-[#8E9992] bg-white text-[12px] font-semibold text-[#1B2620] focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none cursor-pointer"
            >
              <option value="all">Semua Role</option>
              <option value="superadmin">Administrator</option>
              <option value="petugas">Petugas</option>
              <option value="demo">Demo</option>
            </select>
            {(searchQuery.trim() || roleFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setRoleFilter('all');
                  setCurrentSlide(1);
                }}
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[11.5px] font-semibold text-[#1B2620] cursor-pointer"
                title="Reset filter"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Matrix Grid */}
        <div className="relative">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#E6EAE6] border-b border-[#B8C1BB] h-8 text-[11.5px] font-semibold text-[#1B2620]">
                <th className="w-9 px-2 text-right border-r border-[#D6DDD8]">#</th>
                <th className="px-2.5 border-r border-[#D6DDD8]">Nama Lengkap</th>
                <th className="px-2.5 border-r border-[#D6DDD8]">Username</th>
                <th className="px-2.5 border-r border-[#D6DDD8]">Role</th>
                <th className="px-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="text-[12px] bg-white">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="border-b border-[#D6DDD8]">
                    {Array.from({ length: 5 }).map((__, j) => (
                      <td key={j} className="py-2 px-2.5">
                        <div className="h-3.5 bg-[#ECEFEC] animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : isError ? (
                <tr>
                  <td colSpan={5} className="py-4 px-3">
                    <div className="p-2.5 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex flex-wrap items-center justify-between gap-2">
                      <span>Gagal memuat data pengguna.</span>
                      <button
                        type="button"
                        onClick={() => refetch()}
                        className="h-7 px-2.5 rounded-[2px] border border-[#DF9A9A] bg-white text-[#A80000] text-xs font-semibold hover:bg-[#FEE2E2] cursor-pointer"
                      >
                        Coba Lagi
                      </button>
                    </div>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-7 text-center text-[12px] text-[#55625B]">
                    Tidak ada pengguna yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                paginatedUsers.map((u, idx) => {
                  const userInitials = u.fullName
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('') || 'U';
                  return (
                  <tr key={u.id} className="border-b border-[#D6DDD8] even:bg-[#F7F9F7] hover:bg-[#FFF7DB] transition-colors">
                    <td className="w-9 py-1 pr-2 pl-1 bg-[#ECEFEC] border-r border-[#D6DDD8] text-right text-[11px] text-[#55625B] tabular-nums">
                      {(safeUserSlide - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-1 px-2.5 border-r border-[#D6DDD8]">
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-[2px] bg-[#E6EAE6] border border-[#CFD5D1] text-[#1B2620] text-[10px] font-semibold flex items-center justify-center shrink-0">
                          {userInitials}
                        </div>
                        <span className="font-semibold text-[#1B2620]">{u.fullName}</span>
                      </div>
                    </td>
                    <td className="py-1 px-2.5 border-r border-[#D6DDD8] text-[#44514A]">@{u.username}</td>
                    <td className="py-1 px-2.5 border-r border-[#D6DDD8]">
                      <select
                        value={u.role}
                        disabled={u.id === user.id || isProtectedUsername(u.username)}
                        onChange={(e) => {
                          if (!isSuperadmin) {
                            setAccessDeniedOpen(true);
                            return;
                          }
                          setRoleChangeError(null);
                          setPendingRoleChange({
                            targetUser: u,
                            newRole: e.target.value as UserRole,
                          });
                        }}
                        className="h-6 px-2 rounded-[2px] border border-[#8E9992] text-[11.5px] font-semibold text-[#1B2620] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none disabled:bg-[#ECEFEC] disabled:text-[#55625B]"
                      >
                        <option value="superadmin">Administrator</option>
                        <option value="petugas">Petugas</option>
                        <option value="demo">Demo</option>
                      </select>
                    </td>
                    <td className="py-1 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (!isSuperadmin) {
                              setAccessDeniedOpen(true);
                              return;
                            }
                            setDetailUser(u);
                          }}
                          className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#1B2620] border border-[#CFD5D1] bg-white hover:bg-[#F2F4F2] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Detail</span>
                        </button>
                        {!isProtectedUsername(u.username) ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (!isSuperadmin) {
                                setAccessDeniedOpen(true);
                                return;
                              }
                              openEditModal(u);
                            }}
                            className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#1B2620] border border-[#CFD5D1] bg-white hover:bg-[#F2F4F2] cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        ) : u.id === user.id ? (
                          <button
                            type="button"
                            onClick={() => openChangePasswordModal(u)}
                            className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#107E3E] border border-[#9CC9AF] bg-[#E8F5EE] hover:bg-[#DCFCE7] cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Ganti Password</span>
                          </button>
                        ) : null}
                        {isProtectedUsername(u.username) ? (
                          <span className="text-[11px] text-[#68736D] px-1.5">Dilindungi</span>
                        ) : u.id !== user.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (!isSuperadmin) {
                                setAccessDeniedOpen(true);
                                return;
                              }
                              setDeleteUserError(null);
                              setPendingDeleteUser(u);
                            }}
                            className="inline-flex items-center gap-1 h-6 px-2 rounded-[2px] text-[11px] font-semibold text-[#68736D] border border-[#CFD5D1] bg-white hover:bg-[#FBECEC] hover:text-[#BB0000] hover:border-[#E8B4B4] focus-visible:bg-[#FBECEC] focus-visible:text-[#BB0000] focus-visible:border-[#E8B4B4] transition-colors duration-150 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#68736D] px-1.5">Akun Aktif</span>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white via-white/85 to-transparent sm:hidden"
          />
        </div>
        {!isLoading && filteredUsers.length > 0 && (
          <div className="h-9 px-3 border-t border-[#B8C1BB] bg-[#F2F4F2] flex items-center justify-between text-[11.5px] text-[#44514A]">
            <span className="tabular-nums">
              Halaman <strong className="font-semibold text-[#1B2620]">{safeUserSlide}</strong> dari{' '}
              <strong className="font-semibold text-[#1B2620]">{totalUserSlides}</strong>
            </span>
            {totalUserSlides > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeUserSlide <= 1}
                  onClick={() => setCurrentSlide((s) => Math.max(1, s - 1))}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] hover:bg-[#E1E6E2] text-[#1B2620] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Sebelumnya</span>
                </button>
                <button
                  type="button"
                  disabled={safeUserSlide >= totalUserSlides}
                  onClick={() => setCurrentSlide((s) => Math.min(totalUserSlides, s + 1))}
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

      {/* Modal Konfirmasi Hapus Pengguna */}
      <ModalDialog
        open={Boolean(pendingDeleteUser)}
        onClose={() => {
          setDeleteUserError(null);
          setPendingDeleteUser(null);
        }}
        title="Hapus Pengguna?"
        busy={deletingUser}
        maxWidthClass="max-w-sm"
      >
        {pendingDeleteUser && (
          <>
            <div className="p-4 space-y-3">
              <p className="text-[12px] text-[#44514A] leading-relaxed">
                Akun <span className="font-semibold text-[#1B2620]">{pendingDeleteUser.fullName}</span>{' '}
                (<span className="font-medium text-[#1B2620]">{pendingDeleteUser.username}</span>) akan dihapus
                permanen dan tidak dapat digunakan lagi untuk masuk.
              </p>
              {deleteUserError && (
                <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{deleteUserError}</span>
                </div>
              )}
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => {
                  setDeleteUserError(null);
                  setPendingDeleteUser(null);
                }}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingUser}
                onClick={handleConfirmDelete}
                className="h-7 px-3.5 rounded-[2px] bg-[#A80000] border border-[#7F1D1D] hover:bg-[#8A0000] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {deletingUser ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </>
        )}
      </ModalDialog>

      {/* Modal Konfirmasi Sebelum Ubah Role */}
      <ModalDialog
        open={Boolean(pendingRoleChange)}
        onClose={() => {
          setRoleChangeError(null);
          setPendingRoleChange(null);
        }}
        title="Konfirmasi Ubah Role"
        busy={updatingRole}
        maxWidthClass="max-w-sm"
      >
        {pendingRoleChange && (
          <>
            <div className="p-4 space-y-3">
              <p className="text-[12px] text-[#44514A] leading-relaxed">
                Apakah Anda yakin ingin mengubah role{' '}
                <span className="font-semibold text-[#1B2620]">
                  {pendingRoleChange.targetUser.fullName}
                </span>{' '}
                menjadi{' '}
                <span className="font-semibold text-[#107E3E]">
                  {ROLE_LABEL[pendingRoleChange.newRole]}
                </span>
                ?
              </p>
              {roleChangeError && (
                <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{roleChangeError}</span>
                </div>
              )}
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={updatingRole}
                onClick={() => {
                  setRoleChangeError(null);
                  setPendingRoleChange(null);
                }}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={updatingRole}
                onClick={handleConfirmRoleChange}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {updatingRole ? 'Menyimpan...' : 'Yakin'}
              </button>
            </div>
          </>
        )}
      </ModalDialog>

      {/* Modal Detail Pengguna */}
      <ModalDialog
        open={Boolean(detailUser)}
        onClose={() => setDetailUser(null)}
        title="Detail Data Akun"
        maxWidthClass="max-w-md"
      >
        {detailUser && (
          <>
            <div className="p-4 divide-y divide-[#D6DDD8] text-[12px]">
              <div className="py-2 flex justify-between">
                <span className="text-[#55625B]">Nama Lengkap</span>
                <span className="font-semibold text-[#1B2620]">{detailUser.fullName}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#55625B]">Username</span>
                <span className="font-semibold text-[#1B2620]">@{detailUser.username}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#55625B]">Role</span>
                <span className="font-semibold text-[#107E3E]">
                  {ROLE_LABEL[detailUser.role]}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[#55625B]">Password</span>
                <span className="text-[#55625B]">•••••••• (Terenkripsi)</span>
              </div>
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </>
        )}
      </ModalDialog>

      {/* Modal Edit Pengguna */}
      <ModalDialog
        open={Boolean(editUser) && !confirmEditOpen}
        onClose={() => setEditUser(null)}
        title={editUser ? `Edit Data Akun (${editUser.username})` : 'Edit Data Akun'}
        busy={savingEdit}
        maxWidthClass="max-w-md"
      >
        {editUser && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setConfirmEditOpen(true);
            }}
          >
            <div className="p-4 space-y-3">
              {editError && (
                <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}
              <div>
                <label htmlFor="edit-user-fullname" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="edit-user-fullname"
                  type="text"
                  required
                  minLength={2}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620]"
                />
              </div>
              <div>
                <label htmlFor="edit-user-username" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Username
                </label>
                <input
                  id="edit-user-username"
                  type="text"
                  required
                  minLength={3}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620]"
                />
              </div>
              <div>
                <label htmlFor="edit-user-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Password Baru (Opsional, kosongkan jika tidak diubah)
                </label>
                <input
                  id="edit-user-password"
                  type="password"
                  minLength={LIMITS.passwordMinLength}
                  autoComplete="new-password"
                  value={editPassword}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditPassword(val);
                    if (!val) setEditCurrentPassword('');
                  }}
                  placeholder={`Minimal ${LIMITS.passwordMinLength} karakter`}
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                />
              </div>
              {editPassword.length > 0 && (
                <div>
                  <label htmlFor="edit-user-current-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                    Password Anda (konfirmasi)
                  </label>
                  <input
                    id="edit-user-current-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={editCurrentPassword}
                    onChange={(e) => setEditCurrentPassword(e.target.value)}
                    placeholder="Masukkan password akun Anda"
                    className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                  />
                </div>
              )}
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Modal Konfirmasi Simpan Edit Pengguna */}
      <ModalDialog
        open={confirmEditOpen && Boolean(editUser)}
        onClose={() => setConfirmEditOpen(false)}
        title="Konfirmasi Simpan Perubahan"
        busy={savingEdit}
        maxWidthClass="max-w-sm"
        zIndexClass="z-60"
      >
        <div className="p-4">
          <p className="text-[12px] text-[#44514A] leading-relaxed">
            Apakah Anda yakin ingin menyimpan perubahan data akun{' '}
            <span className="font-semibold text-[#1B2620]">{editFullName}</span>?
          </p>
        </div>
        <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
          <button
            type="button"
            disabled={savingEdit}
            onClick={() => setConfirmEditOpen(false)}
            className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={savingEdit}
            onClick={handleConfirmEdit}
            className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
          >
            {savingEdit ? 'Menyimpan...' : 'Yakin'}
          </button>
        </div>
      </ModalDialog>

      {/* Modal Konfirmasi Berhasil */}
      <ModalDialog
        open={Boolean(successPopup)}
        onClose={() => setSuccessPopup(null)}
        title={successPopup?.title ?? 'Berhasil'}
        titleIcon={<CheckCircle2 className="w-3.5 h-3.5 text-[#88DFAA] shrink-0" />}
        maxWidthClass="max-w-sm"
        zIndexClass="z-60"
      >
        {successPopup && (
          <>
            <div className="p-4">
              <p className="text-[12px] text-[#44514A] leading-relaxed">{successPopup.message}</p>
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSuccessPopup(null)}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold cursor-pointer"
              >
                OK
              </button>
            </div>
          </>
        )}
      </ModalDialog>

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

      {/* Modal Ganti Password Akun Dilindungi */}
      <ModalDialog
        open={Boolean(passwordTargetUser)}
        onClose={() => setPasswordTargetUser(null)}
        title={passwordTargetUser ? `Ganti Password (${passwordTargetUser.username})` : 'Ganti Password'}
        busy={savingPassword}
        maxWidthClass="max-w-md"
      >
        {passwordTargetUser && (
          <form onSubmit={handleChangeProtectedPassword}>
            <div className="p-4 space-y-3">
              <p className="text-[12px] text-[#44514A] leading-relaxed">
                Username dan role akun ini tetap dilindungi. Setelah password diganti, semua sesi login di perangkat lain akan otomatis keluar.
              </p>
              {passwordError && (
                <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{passwordError}</span>
                </div>
              )}
              <div>
                <label htmlFor="protected-current-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Password Lama
                </label>
                <input
                  id="protected-current-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                />
              </div>
              <div>
                <label htmlFor="protected-new-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Password Baru
                </label>
                <input
                  id="protected-new-password"
                  type="password"
                  required
                  minLength={LIMITS.passwordMinLength}
                  autoComplete="new-password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  placeholder={`Minimal ${LIMITS.passwordMinLength} karakter`}
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                />
              </div>
              <div>
                <label htmlFor="protected-confirm-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                  Konfirmasi Password Baru
                </label>
                <input
                  id="protected-confirm-password"
                  type="password"
                  required
                  minLength={LIMITS.passwordMinLength}
                  autoComplete="new-password"
                  value={confirmNewPasswordInput}
                  onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
                />
              </div>
            </div>
            <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
              <button
                type="button"
                disabled={savingPassword}
                onClick={() => setPasswordTargetUser(null)}
                className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingPassword}
                className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
              >
                {savingPassword ? 'Menyimpan...' : 'Simpan Password'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Modal Tambah Pengguna */}
      <ModalDialog
        open={showAdd && isSuperadmin}
        onClose={() => setShowAdd(false)}
        title="Tambah Pengguna Baru"
        busy={submitting}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAdd}>
          <div className="p-4 space-y-3">
            {errorMsg && (
              <div className="p-2 rounded-[2px] bg-[#FBECEC] border border-[#DF9A9A] text-[#A80000] text-[12px] flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            <div>
              <label htmlFor="add-user-fullname" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">
                Nama Lengkap (Untuk Tanda Tangan Kwitansi)
              </label>
              <input
                id="add-user-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzi"
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
            <div>
              <label htmlFor="add-user-username" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">Username</label>
              <input
                id="add-user-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Minimal 3 karakter"
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
            <div>
              <label htmlFor="add-user-password" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">Password</label>
              <input
                id="add-user-password"
                type="password"
                required
                minLength={LIMITS.passwordMinLength}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={`Minimal ${LIMITS.passwordMinLength} karakter`}
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620] placeholder:text-[#55625B]"
              />
            </div>
            <div>
              <label htmlFor="add-user-role" className="block text-[11.5px] font-semibold text-[#1B2620] mb-1">Role</label>
              <select
                id="add-user-role"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full h-8 px-2.5 rounded-[2px] border border-[#8E9992] bg-white focus:border-[#107E3E] focus:bg-[#FFFCE8] focus:outline-none text-[12px] text-[#1B2620]"
              >
                <option value="petugas">Petugas</option>
                <option value="superadmin">Administrator</option>
                <option value="demo">Demo</option>
              </select>
            </div>
          </div>
          <div className="bg-[#EBEEEB] border-t border-[#B8C1BB] px-4 py-2 flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowAdd(false)}
              className="h-7 px-3 rounded-[2px] border border-[#97A29B] bg-[#EFF2EF] text-[12px] font-semibold text-[#1B2620] hover:bg-[#E1E6E2] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-7 px-3.5 rounded-[2px] bg-[#107E3E] border border-[#0A4A24] hover:bg-[#0D6431] text-white text-[12px] font-semibold disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
