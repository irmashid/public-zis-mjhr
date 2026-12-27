import type {
  User as DbUser,
  ZakatSetting as DbZakatSetting,
  Transaction as DbTransaction,
  TransactionMuzakki as DbTransactionMuzakki,
} from '@/db/schema';
import type { UserRole, ZakatType } from '@shared/schemas';

export type { UserRole, ZakatType };

export type AuthUser = Pick<DbUser, 'id' | 'username' | 'fullName' | 'role'> & {
  createdAt?: DbUser['createdAt'];
};

export type ZakatSetting = Omit<DbZakatSetting, 'updatedAt'> & {
  updatedAt?: DbZakatSetting['updatedAt'];
};

export type Transaction = Omit<DbTransaction, 'deletedAt' | 'deletedBy' | 'idempotencyKey'>;
export type TransactionMuzakki = DbTransactionMuzakki;

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PublicTransactionRow {
  rowKey: string;
  receiptNumber: string;
  hijriYear: string;
  zakatType: ZakatType;
  muzakkiCount: number;
  zakatMoneyAmount: number;
  zakatRiceAmount: number;
  infaqAmount: number;
  createdDate: string;
}

export interface DashboardComparison {
  previousHijriYear: string;
  previousTotalMoney: number;
  diffAmount: number;
  diffPercent: number | null;
}

export interface DashboardData {
  activeHijriYear: string;
  summary: {
    uangTotal: number;
    uangMuzakki: number;
    berasTotal: number;
    berasMuzakki: number;
    malTotal: number;
    malMuzakki: number;
    infaqTotal: number;
  };
  comparison?: DashboardComparison;
  chart7Days: {
    date: string;
    label: string;
    uang: number;
    mal: number;
    infaq: number;
    count: number;
  }[];
  recentTransactions: Transaction[];
  pagination: PaginationMeta;
}

export interface PublicDashboardData extends Omit<DashboardData, 'recentTransactions'> {
  recentTransactions: PublicTransactionRow[];
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

// Disimpan khusus di memori (bukan localStorage/sessionStorage).
let stepUpTokenMemory: { token: string; expiresAtMs: number } | null = null;
let stepUpRequestHandler: (() => Promise<string | null>) | null = null;

export function clearStepUpToken(): void {
  stepUpTokenMemory = null;
}

export function setStepUpToken(token: string, expiresInSeconds: number): void {
  stepUpTokenMemory = {
    token,
    expiresAtMs: Date.now() + expiresInSeconds * 1000,
  };
}

export function registerStepUpHandler(handler: (() => Promise<string | null>) | null): void {
  stepUpRequestHandler = handler;
}

function getActiveStepUpToken(): string | null {
  if (!stepUpTokenMemory) return null;
  if (Date.now() >= stepUpTokenMemory.expiresAtMs) {
    stepUpTokenMemory = null;
    return null;
  }
  return stepUpTokenMemory.token;
}

const REQUEST_TIMEOUT_MS = 15_000;

export function createRequestAbortController(
  externalSignal?: AbortSignal | null,
  timeoutMs = REQUEST_TIMEOUT_MS
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Request timeout', 'TimeoutError'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const cleanup = () => {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  };

  return { signal: controller.signal, cleanup };
}

async function request<T>(
  url: string,
  options?: RequestInit,
  internalFlags?: { skipStepUpRetry?: boolean }
): Promise<T> {
  const { headers: optionHeaders, signal: externalSignal, ...restOptions } = options ?? {};
  const mergedHeaders = new Headers(optionHeaders);
  if (restOptions.body !== undefined && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }
  const activeStepUp = getActiveStepUpToken();
  if (activeStepUp && !mergedHeaders.has('X-Step-Up-Token')) {
    mergedHeaders.set('X-Step-Up-Token', activeStepUp);
  }

  const { signal, cleanup } = createRequestAbortController(externalSignal);
  let res: Response;
  let data: { error?: string; code?: string };
  try {
    res = await fetch(url, {
      credentials: 'include',
      ...restOptions,
      headers: mergedHeaders,
      signal,
    });
    data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  } finally {
    cleanup();
  }

  if (!res.ok) {
    if (
      res.status === 403 &&
      data.code === 'STEP_UP_REQUIRED' &&
      !internalFlags?.skipStepUpRetry &&
      stepUpRequestHandler
    ) {
      clearStepUpToken();
      const newToken = await stepUpRequestHandler();
      if (newToken) {
        const retryHeaders = new Headers(optionHeaders);
        if (restOptions.body !== undefined && !retryHeaders.has('Content-Type')) {
          retryHeaders.set('Content-Type', 'application/json');
        }
        retryHeaders.set('X-Step-Up-Token', newToken);
        return request<T>(
          url,
          { ...restOptions, headers: retryHeaders, signal: externalSignal },
          { skipStepUpRetry: true }
        );
      }
    }
    throw new ApiError(
      data.error || `Terjadi kesalahan (${res.status})`,
      res.status,
      data.code
    );
  }
  return data as T;
}

async function loadDemoStore() {
  return import('./demoStore');
}

let currentDemoUser: AuthUser | null = null;

export function isDemoModeActive(): boolean {
  return currentDemoUser !== null;
}

export const api = {
  login: async (body: { username: string; password: string }) => {
    clearStepUpToken();
    const res = await request<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (res.user.role === 'demo') {
      currentDemoUser = res.user;
      const { resetDemoStore } = await loadDemoStore();
      resetDemoStore();
    } else {
      currentDemoUser = null;
    }
    return res;
  },
  stepUp: async (password: string) => {
    const res = await request<{ stepUpToken: string; expiresIn: number }>(
      '/api/auth/step-up',
      {
        method: 'POST',
        body: JSON.stringify({ password }),
      },
      { skipStepUpRetry: true }
    );
    setStepUpToken(res.stepUpToken, res.expiresIn);
    return res;
  },
  logout: async () => {
    clearStepUpToken();
    const wasDemo = currentDemoUser !== null;
    currentDemoUser = null;
    if (wasDemo) {
      const { resetDemoStore } = await loadDemoStore();
      resetDemoStore();
    }
    return request<{ success: boolean }>('/api/auth/logout', {
      method: 'POST',
    });
  },
  me: async () => {
    const res = await request<{ user: AuthUser }>('/api/auth/me');
    if (res.user.role === 'demo') {
      currentDemoUser = res.user;
    } else {
      currentDemoUser = null;
    }
    return res;
  },

  getDashboard: async (params?: { hijriYear?: string; page?: number; pageSize?: number }) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.getDashboard(params);
    }
    const qs = new URLSearchParams();
    if (params?.hijriYear) qs.set('hijriYear', params.hijriYear);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    const query = qs.toString();
    return request<DashboardData>(`/api/dashboard${query ? `?${query}` : ''}`);
  },

  getPublicDashboard: (
    params?: { hijriYear?: string; page?: number; pageSize?: number },
    options?: { signal?: AbortSignal }
  ) => {
    const qs = new URLSearchParams();
    if (params?.hijriYear) qs.set('hijriYear', params.hijriYear);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    const query = qs.toString();
    return request<PublicDashboardData>(
      `/api/public/dashboard${query ? `?${query}` : ''}`,
      options?.signal ? { signal: options.signal } : undefined
    );
  },

  getSettings: async () => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.getSettings();
    }
    return request<{ setting: ZakatSetting | null; history: ZakatSetting[] }>('/api/settings');
  },
  updateSettings: async (body: {
    hijriYear: string;
    moneyPerMuzakki: number;
    ricePerMuzakki: number;
  }) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.updateSettings(body);
    }
    return request<{ setting: ZakatSetting }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  updateSettingById: async (
    id: number,
    body: {
      hijriYear: string;
      moneyPerMuzakki: number;
      ricePerMuzakki: number;
    }
  ) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.updateSettingById(id, body);
    }
    return request<{ setting: ZakatSetting }>(`/api/settings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  deleteSettingById: async (id: number) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.deleteSettingById(id);
    }
    return request<{ success: boolean }>(`/api/settings/${id}`, {
      method: 'DELETE',
    });
  },

  getTransactions: async (params?: {
    search?: string;
    zakatType?: string;
    hijriYear?: string;
    page?: number;
    pageSize?: number;
    all?: boolean;
  }) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.getTransactions(params);
    }
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.zakatType) qs.set('zakatType', params.zakatType);
    if (params?.hijriYear) qs.set('hijriYear', params.hijriYear);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    if (params?.all) qs.set('all', 'true');
    const query = qs.toString();
    return request<{
      transactions: Transaction[];
      pagination: PaginationMeta;
      truncated?: boolean;
      maxExportRows?: number;
    }>(
      `/api/transactions${query ? `?${query}` : ''}`
    );
  },

  getTransaction: async (id: number) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.getTransactionById(id);
    }
    return request<{ transaction: Transaction; muzakkis: TransactionMuzakki[] }>(
      `/api/transactions/${id}`
    );
  },

  createTransaction: async (body: {
    zakatType: ZakatType;
    muzakkiNames: string[];
    zakatMoneyAmount: number;
    zakatRiceAmount: number;
    infaqAmount: number;
    amountPaid: number;
    hijriYear?: string;
    expectedMoneyPerMuzakki?: number;
    expectedRicePerMuzakki?: number;
    idempotencyKey?: string;
  }) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.createTransaction(body, currentDemoUser.fullName);
    }
    return request<{ transaction: Transaction; muzakkis: TransactionMuzakki[] }>(
      '/api/transactions',
      {
        method: 'POST',
        body: JSON.stringify(body),
      }
    );
  },

  updateTransaction: async (
    id: number,
    body: {
      zakatType: ZakatType;
      muzakkiNames: string[];
      zakatMoneyAmount: number;
      zakatRiceAmount: number;
      infaqAmount: number;
      amountPaid: number;
    }
  ) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.updateTransaction(id, body);
    }
    return request<{ transaction: Transaction; muzakkis: TransactionMuzakki[] }>(
      `/api/transactions/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      }
    );
  },

  deleteTransaction: async (id: number) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.deleteTransaction(id);
    }
    return request<{ success: boolean }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    });
  },

  getUsers: async () => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.getUsers();
    }
    return request<{ users: AuthUser[] }>('/api/users');
  },
  createUser: async (body: {
    username: string;
    password: string;
    fullName: string;
    role: UserRole;
  }) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.createUser(body);
    }
    return request<{ user: AuthUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
  updateUser: async (
    id: number,
    body: {
      username: string;
      fullName: string;
      currentPassword?: string;
      password?: string;
    }
  ) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.updateUser(id, body);
    }
    return request<{ user: AuthUser }>(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  updateUserRole: async (id: number, role: UserRole) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.updateUserRole(id, role);
    }
    return request<{ user: AuthUser }>(`/api/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    });
  },
  deleteUser: async (id: number) => {
    if (currentDemoUser) {
      const { demoStore } = await loadDemoStore();
      return demoStore.deleteUser(id);
    }
    return request<{ success: boolean }>(`/api/users/${id}`, {
      method: 'DELETE',
    });
  },

  getPrayerTimes: () =>
    request<{
      location: string;
      date: string;
      timings: Record<'Subuh' | 'Dzuhur' | 'Ashar' | 'Maghrib' | 'Isya', string>;
    }>('/api/prayer-times'),
};
