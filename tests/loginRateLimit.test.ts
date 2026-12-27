import { describe, expect, it } from 'vitest';
import { app } from '../server/app';
import { hashPassword } from '../server/lib/password';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

interface AttemptRow {
  attempt_key: string;
  failed_count: number;
  locked_until: string | null;
  updated_at: string;
}

interface MockUser {
  id: number;
  username: string;
  password_hash: string;
  full_name: string;
  role: 'superadmin' | 'petugas' | 'demo';
  token_version: number;
  created_at: string;
}

function createRateLimitMockD1(
  initialAttempts: AttemptRow[] = [],
  initialUsers: MockUser[] = []
) {
  const attempts = new Map<string, AttemptRow>(
    initialAttempts.map((row) => [row.attempt_key, { ...row }])
  );
  const usersByLower = new Map<string, MockUser>(
    initialUsers.map((u) => [u.username.toLowerCase(), { ...u }])
  );

  const audits: Array<{ action: string }> = [];
  let cleanupCalls = 0;

  // Serialisasi eksekusi batch untuk meniru transaksi atomik SQLite/D1.
  let queue: Promise<unknown> = Promise.resolve();
  const serialize = <T>(fn: () => T): Promise<T> => {
    const next = queue.then(() => fn());
    queue = next.catch(() => {});
    return next;
  };

  const execStatement = (query: string, vals: unknown[]) => {
    const lower = query.toLowerCase().trim();

    if (lower.startsWith('insert into "audit_logs"')) {
      audits.push({ action: String(vals[3] ?? '') });
      return { results: [], success: true, meta: {} };
    }

    if (lower.startsWith('insert into login_attempts')) {
      const [key, nowIso, _now2, _now3, _now4, maxFailures, lockUntilIso] = vals as [
        string,
        string,
        string,
        string,
        string,
        number,
        string,
        string,
      ];
      const existing = attempts.get(key);
      const nowMs = Date.parse(nowIso);
      const prevLockMs = existing?.locked_until ? Date.parse(existing.locked_until) : NaN;
      const isPrevLockExpired = Number.isFinite(prevLockMs) && prevLockMs <= nowMs;
      const isPrevLockActive = Number.isFinite(prevLockMs) && prevLockMs > nowMs;

      let nextCount: number;
      let nextLockedUntil: string | null;
      if (!existing) {
        nextCount = 1;
        nextLockedUntil = null;
      } else if (isPrevLockExpired) {
        nextCount = 1;
        nextLockedUntil = null;
      } else {
        nextCount = existing.failed_count + 1;
        nextLockedUntil = isPrevLockActive
          ? existing.locked_until
          : nextCount >= maxFailures
            ? lockUntilIso
            : null;
      }

      const row: AttemptRow = {
        attempt_key: key,
        failed_count: nextCount,
        locked_until: nextLockedUntil,
        updated_at: nowIso,
      };
      attempts.set(key, row);
      return { results: [row], success: true, meta: {} };
    }

    if (lower.startsWith('update login_attempts')) {
      const [maxFailures, nowIso, key] = vals as [number, string, string];
      const existing = attempts.get(key);
      if (existing) {
        const nextCount = Math.max(existing.failed_count - 1, 0);
        existing.failed_count = nextCount;
        if (nextCount < maxFailures) existing.locked_until = null;
        existing.updated_at = nowIso;
        attempts.set(key, existing);
      }
      return { results: [], success: true, meta: {} };
    }

    if (lower.startsWith('delete from login_attempts')) {
      if (lower.includes('failed_count <= 0')) {
        const key = vals[0] as string;
        const row = attempts.get(key);
        if (row && row.failed_count <= 0) attempts.delete(key);
      } else if (lower.includes('julianday(updated_at)')) {
        cleanupCalls += 1;
        const [staleBeforeIso, nowIso] = vals as [string, string];
        const staleMs = Date.parse(staleBeforeIso);
        const nowMs = Date.parse(nowIso);
        for (const [key, row] of attempts.entries()) {
          const updatedMs = Date.parse(row.updated_at);
          const lockMs = row.locked_until ? Date.parse(row.locked_until) : NaN;
          const isLockExpiredOrNull = !Number.isFinite(lockMs) || lockMs <= nowMs;
          if (updatedMs < staleMs && isLockExpiredOrNull) {
            attempts.delete(key);
          }
        }
      } else {
        const key = vals[0] as string;
        attempts.delete(key);
      }
      return { results: [], success: true, meta: {} };
    }

    return { results: [], success: true, meta: {} };
  };

  const makePrepared = (query: string) => {
    let boundValues: unknown[] = [];
    const statement = {
      query,
      getBound: () => boundValues,
      bind: (...values: unknown[]) => {
        boundValues = values;
        return statement;
      },
      raw: async () => {
        const lower = query.toLowerCase();
        if (lower.includes('from "users"')) {
          const usernameKey = String(boundValues[0] ?? '').toLowerCase();
          const u = usersByLower.get(usernameKey);
          if (!u) return [];
          return [[u.id, u.username, u.password_hash, u.full_name, u.role, u.token_version, u.created_at]];
        }
        return [];
      },
      all: async () => serialize(() => execStatement(query, boundValues)),
      first: async () => {
        const res = await serialize(() => execStatement(query, boundValues));
        return res.results[0] ?? null;
      },
      run: async () => serialize(() => execStatement(query, boundValues)),
    };
    return statement;
  };

  const db = {
    prepare: (query: string) => makePrepared(query),
    batch: async (statements: Array<{ query: string; getBound: () => unknown[] }>) =>
      serialize(() => statements.map((stmt) => execStatement(stmt.query, stmt.getBound()))),
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return { db, attempts, audits, getCleanupCalls: () => cleanupCalls };
}

function postLogin(
  env: Bindings,
  ip: string | null,
  username: string,
  password = 'wrong-password'
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Origin: 'http://localhost',
  };
  if (ip !== null) {
    headers['CF-Connecting-IP'] = ip;
  }
  return app.request(
    '/api/auth/login',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ username, password }),
    },
    env
  );
}

describe('login rate limit atomik', () => {
  it('memblokir (429) IP yang gagal 20 kali meski ganti-ganti username tanpa mengunci IP lain', async () => {
    const { db, attempts } = createRateLimitMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    for (let i = 1; i <= 19; i++) {
      const res = await postLogin(env, '203.0.113.10', `user${i}`);
      expect(res.status, `attempt ${i}`).toBe(401);
    }

    // Percobaan ke-20 dari IP yang sama dengan username baru memicu kunci 429
    const lockedTrigger = await postLogin(env, '203.0.113.10', 'user20');
    expect(lockedTrigger.status).toBe(429);
    expect(attempts.get('203.0.113.10:__ip__')?.failed_count).toBe(20);
    expect(attempts.get('203.0.113.10:__ip__')?.locked_until).toBeTruthy();

    // Username baru lain dari IP yang sama tetap ditolak 429
    const stillLocked = await postLogin(env, '203.0.113.10', 'irmashid');
    expect(stillLocked.status).toBe(429);

    // IP berbeda tidak ikut terkunci
    const otherIp = await postLogin(env, '198.51.100.25', 'irmashid');
    expect(otherIp.status).toBe(401);
  });

  it('menahan gelombang request paralel (Promise.all) sehingga semua percobaan terhitung atomik', async () => {
    const { db, attempts } = createRateLimitMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        postLogin(env, '203.0.113.55', 'targetadmin', `guess-${idx}`)
      )
    );

    const status401 = responses.filter((r) => r.status === 401).length;
    const status429 = responses.filter((r) => r.status === 429).length;

    expect(status401).toBe(4);
    expect(status429).toBe(6);
    expect(attempts.get('203.0.113.55:targetadmin')?.failed_count).toBe(10);
    expect(attempts.get('203.0.113.55:targetadmin')?.locked_until).toBeTruthy();
  });

  it('membatasi brute force terdistribusi lintas IP per username tanpa mengunci username lain', async () => {
    const { db, attempts } = createRateLimitMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    for (let i = 1; i <= 19; i++) {
      const res = await postLogin(env, `198.51.100.${i}`, 'adminku');
      expect(res.status, `distributed attempt ${i}`).toBe(401);
    }

    const trigger = await postLogin(env, '198.51.100.200', 'adminku');
    expect(trigger.status).toBe(429);
    expect(attempts.get('user:adminku')?.failed_count).toBe(20);

    // Username lain dari IP yang sama tetap bisa mencoba
    const otherUser = await postLogin(env, '198.51.100.200', 'petugaslain');
    expect(otherUser.status).toBe(401);
  });

  it('login sukses mengurangi reservasi sendiri tanpa menghitung kegagalan bersih', async () => {
    const passwordHash = await hashPassword('PasswordAmanBanget#2026');
    const { db, attempts } = createRateLimitMockD1([], [
      {
        id: 1,
        username: 'petugas1',
        password_hash: passwordHash,
        full_name: 'Petugas Satu',
        role: 'petugas',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    // 2 kali gagal
    expect((await postLogin(env, '203.0.113.77', 'petugas1', 'salah-1')).status).toBe(401);
    expect((await postLogin(env, '203.0.113.77', 'petugas1', 'salah-2')).status).toBe(401);
    expect(attempts.get('203.0.113.77:__ip__')?.failed_count).toBe(2);

    // Login sukses: userIpKey dihapus, ipKey & globalUserKey tetap 2 (bukan 3)
    const ok = await postLogin(env, '203.0.113.77', 'petugas1', 'PasswordAmanBanget#2026');
    expect(ok.status).toBe(200);
    expect(attempts.has('203.0.113.77:petugas1')).toBe(false);
    expect(attempts.get('203.0.113.77:__ip__')?.failed_count).toBe(2);
    expect(attempts.get('user:petugas1')?.failed_count).toBe(2);
  });

  it('menghapus baris login_attempts stale > 24 jam tanpa menghapus lock aktif', async () => {
    const staleIso = new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString();
    const recentIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const futureLockIso = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { db, attempts } = createRateLimitMockD1([
      {
        attempt_key: '192.0.2.1:olduser',
        failed_count: 3,
        locked_until: null,
        updated_at: staleIso,
      },
      {
        attempt_key: '192.0.2.2:recentuser',
        failed_count: 2,
        locked_until: null,
        updated_at: recentIso,
      },
      {
        attempt_key: '192.0.2.3:lockeduser',
        failed_count: 5,
        locked_until: futureLockIso,
        updated_at: staleIso,
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    const res = await postLogin(env, '192.0.2.99', 'someone');
    expect(res.status).toBe(401);

    expect(attempts.has('192.0.2.1:olduser')).toBe(false);
    expect(attempts.has('192.0.2.2:recentuser')).toBe(true);
    expect(attempts.has('192.0.2.3:lockeduser')).toBe(true);
    expect(attempts.has('192.0.2.99:someone')).toBe(true);
    expect(attempts.has('192.0.2.99:__ip__')).toBe(true);
  });

  it('menolak login tanpa CF-Connecting-IP di produksi dan menolak IP tidak valid', async () => {
    const { db, attempts } = createRateLimitMockD1();
    const prodEnv: Bindings = {
      DB: db,
      JWT_SECRET: TEST_SECRET,
      APP_ENV: 'production',
      APP_ORIGIN: 'https://zis.example.org',
    };

    const postProd = (ip: string | null) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Origin: 'https://zis.example.org',
      };
      if (ip !== null) headers['CF-Connecting-IP'] = ip;
      return app.request(
        'https://zis.example.org/api/auth/login',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ username: 'irmashid', password: 'wrong-password' }),
        },
        prodEnv
      );
    };

    const missingIp = await postProd(null);
    expect(missingIp.status).toBe(400);
    expect(attempts.has('unknown:irmashid')).toBe(false);

    const malformedIp = await postProd('not-an-ip:inject');
    expect(malformedIp.status).toBe(400);

    const tooLongIp = await postProd('1'.repeat(60));
    expect(tooLongIp.status).toBe(400);
  });

  it('request berulang saat terkunci tidak memicu cleanup dan menduplikasi audit auth.login_locked', async () => {
    const { db, audits, getCleanupCalls } = createRateLimitMockD1();
    const env: Bindings = { DB: db, JWT_SECRET: TEST_SECRET, APP_ENV: 'development' };

    // 4 gagal pertama -> 401
    for (let i = 1; i <= 4; i++) {
      expect((await postLogin(env, '203.0.113.88', 'spamtarget')).status).toBe(401);
    }
    const cleanupsBeforeLock = getCleanupCalls();

    // Percobaan ke-5 memicu lock -> audit auth.login_locked tercatat 1 kali, tanpa cleanup
    expect((await postLogin(env, '203.0.113.88', 'spamtarget')).status).toBe(429);

    // 10 percobaan lanjutan saat sudah locked -> semua 429, tanpa cleanup tambahan, tanpa audit tambahan
    for (let i = 1; i <= 10; i++) {
      expect((await postLogin(env, '203.0.113.88', 'spamtarget')).status).toBe(429);
    }

    expect(getCleanupCalls()).toBe(cleanupsBeforeLock);
    const lockedAudits = audits.filter((a) => a.action === 'auth.login_locked');
    expect(lockedAudits).toHaveLength(1);
  });
});
