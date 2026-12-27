import { describe, expect, it } from 'vitest';
import {
  createActiveSessionRow,
  signTestSessionCookie,
  signTestStepUpToken,
  toSessionRawRow,
} from './helpers/auth';
import { app } from '../server/app';
import { hashPassword } from '../server/lib/password';
import type { Bindings } from '../server/types';

const TEST_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

interface MockUserRow {
  id: number;
  username: string;
  full_name: string;
  role: 'superadmin' | 'petugas' | 'demo';
  token_version: number;
  password_hash: string;
  created_at: string;
}

function createMockD1(mockUsers: MockUserRow[]): D1Database {
  const sessions = new Map<string, ReturnType<typeof createActiveSessionRow>>();
  for (const u of mockUsers) {
    const s = createActiveSessionRow(u.id);
    sessions.set(s.id, s);
  }

  const execQuery = (query: string, boundValues: unknown[]) => {
    const lower = query.toLowerCase();
    if (lower.startsWith('insert into "sessions"')) {
      const [id, userId, createdAt, lastSeenAt, expiresAt, revokedAt] = boundValues as [
        string,
        number,
        string,
        string,
        string,
        string | null,
      ];
      sessions.set(id, {
        id,
        user_id: userId,
        created_at: createdAt,
        last_seen_at: lastSeenAt,
        expires_at: expiresAt,
        revoked_at: revokedAt ?? null,
      });
      return [];
    }
    if (lower.startsWith('update "sessions"') && lower.includes('revoked_at')) {
      const [revokedAt, userId] = boundValues as [string, number];
      for (const s of sessions.values()) {
        if (s.user_id === userId && s.revoked_at === null) {
          s.revoked_at = revokedAt;
        }
      }
      return [];
    }
    if (lower.startsWith('update "users"') && lower.includes('returning')) {
      const newHash = boundValues[0] as string;
      const nextTv = boundValues[1] as number;
      const id = boundValues[2] as number;
      const found = mockUsers.find((u) => u.id === id);
      if (!found) return [];
      found.password_hash = newHash;
      found.token_version = nextTv;
      return [[found.id, found.username, found.full_name, found.role, found.token_version, found.created_at]];
    }
    if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
      const sid = String(boundValues[0] ?? '');
      const s = sessions.get(sid);
      return s ? [toSessionRawRow(s)] : [];
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
      const id = boundValues[0];
      const found = mockUsers.find((u) => u.id === id);
      if (!found) return [];
      if (lower.includes('"password_hash"')) {
        return [[found.id, found.username, found.full_name, found.role, found.password_hash, found.token_version]];
      }
      return [[found.id, found.username, found.full_name, found.role, found.token_version]];
    }
    return [];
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
      raw: async () => execQuery(query, boundValues),
      all: async () => ({ results: execQuery(query, boundValues), success: true, meta: {} }),
      first: async () => null,
      run: async () => {
        execQuery(query, boundValues);
        return { results: [], success: true, meta: {} };
      },
    };
    return statement;
  };

  return {
    prepare: (query: string) => makePrepared(query),
    batch: async (stmts: Array<{ query: string; getBound: () => unknown[] }>) =>
      stmts.map((s) => ({ results: execQuery(s.query, s.getBound()), success: true, meta: {} })),
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;
}

async function makeAuthCookie(
  user: Pick<MockUserRow, 'id' | 'username' | 'full_name' | 'role' | 'token_version'>,
  secret = TEST_SECRET
): Promise<string> {
  return signTestSessionCookie(
    {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      tv: user.token_version,
    },
    { secret }
  );
}

function extractSessionCookie(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('zis_session=')) ?? '';
}

function createUsersFixture(irmashidHash = 'placeholder'): MockUserRow[] {
  return [
    {
      id: 1,
      username: 'Irmashid',
      full_name: 'IRMASHID',
      role: 'superadmin',
      token_version: 0,
      password_hash: irmashidHash,
      created_at: '2026-01-01 00:00:00',
    },
    {
      id: 2,
      username: 'petugas1',
      full_name: 'Petugas Satu',
      role: 'petugas',
      token_version: 0,
      password_hash: 'placeholder',
      created_at: '2026-01-01 00:00:00',
    },
    {
      id: 3,
      username: 'demo',
      full_name: 'Akun Demo',
      role: 'demo',
      token_version: 0,
      password_hash: 'placeholder',
      created_at: '2026-01-01 00:00:00',
    },
    {
      id: 4,
      username: 'admin2',
      full_name: 'Admin Dua',
      role: 'superadmin',
      token_version: 0,
      password_hash: 'placeholder',
      created_at: '2026-01-01 00:00:00',
    },
  ];
}

describe('RBAC & keamanan API (app.request)', () => {
  const makeEnv = (usersFixture = createUsersFixture(), secret = TEST_SECRET): Bindings => ({
    DB: createMockD1(usersFixture),
    JWT_SECRET: secret,
    APP_ENV: 'development',
  });

  it('menolak 401 tanpa cookie sesi', async () => {
    const res = await app.request('/api/transactions', {}, makeEnv());
    expect(res.status).toBe(401);
  });

  it('gagal keras 500 jika JWT_SECRET kosong atau terlalu pendek', async () => {
    const users = createUsersFixture();
    const cookie = await makeAuthCookie(users[0]);
    const resEmpty = await app.request(
      '/api/auth/me',
      { headers: { Cookie: cookie } },
      makeEnv(users, '')
    );
    expect(resEmpty.status).toBe(500);
    const body = (await resEmpty.json()) as { error: string; ref?: string };
    expect(body.error).not.toContain('JWT_SECRET');
    expect(body.ref).toBeTruthy();

    const resShort = await app.request(
      '/api/auth/me',
      { headers: { Cookie: cookie } },
      makeEnv(users, 'pendek')
    );
    expect(resShort.status).toBe(500);
  });

  it('menolak 401 jika user sudah dihapus meski JWT masih valid', async () => {
    const ghostCookie = await makeAuthCookie({
      id: 999,
      username: 'dihapus',
      full_name: 'User Dihapus',
      role: 'superadmin',
      token_version: 0,
    });
    const res = await app.request(
      '/api/transactions',
      { headers: { Cookie: ghostCookie } },
      makeEnv()
    );
    expect(res.status).toBe(401);
  });

  it('menolak 401 jika token_version JWT sudah kedaluwarsa', async () => {
    const users = createUsersFixture();
    users[0].token_version = 2;
    const staleCookie = await makeAuthCookie({ ...users[0], token_version: 1 });
    const res = await app.request(
      '/api/auth/me',
      { headers: { Cookie: staleCookie } },
      makeEnv(users)
    );
    expect(res.status).toBe(401);
  });

  it('memblokir peran demo (403) di semua endpoint data asli', async () => {
    const users = createUsersFixture();
    const demoCookie = await makeAuthCookie(users[2]);
    const endpoints: Array<{ method: string; path: string; body?: string }> = [
      { method: 'GET', path: '/api/transactions' },
      { method: 'GET', path: '/api/transactions/1' },
      {
        method: 'POST',
        path: '/api/transactions',
        body: JSON.stringify({ zakatType: 'uang', muzakkiNames: ['TES'], amountPaid: 50000 }),
      },
      { method: 'GET', path: '/api/users' },
      { method: 'GET', path: '/api/dashboard' },
      { method: 'GET', path: '/api/settings' },
    ];

    for (const ep of endpoints) {
      const res = await app.request(
        ep.path,
        {
          method: ep.method,
          headers: {
            Cookie: demoCookie,
            ...(ep.body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: ep.body,
        },
        makeEnv(users)
      );
      expect(res.status, `${ep.method} ${ep.path}`).toBe(403);
    }

    const meRes = await app.request(
      '/api/auth/me',
      { headers: { Cookie: demoCookie } },
      makeEnv(users)
    );
    expect(meRes.status).toBe(200);
  });

  it('menolak peran petugas (403) pada endpoint khusus superadmin', async () => {
    const users = createUsersFixture();
    const petugasCookie = await makeAuthCookie(users[1]);

    const delTx = await app.request(
      '/api/transactions/1',
      {
        method: 'DELETE',
        headers: { Cookie: petugasCookie, Origin: 'http://localhost' },
      },
      makeEnv(users)
    );
    expect(delTx.status).toBe(403);
    const delBody = (await delTx.json()) as { error: string };
    expect(delBody.error).toContain('Superadmin');

    const putSettings = await app.request(
      '/api/settings',
      {
        method: 'PUT',
        headers: {
          Cookie: petugasCookie,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 50000, ricePerMuzakki: 3.5 }),
      },
      makeEnv(users)
    );
    expect(putSettings.status).toBe(403);

    const delUser = await app.request(
      '/api/users/1',
      {
        method: 'DELETE',
        headers: { Cookie: petugasCookie, Origin: 'http://localhost' },
      },
      makeEnv(users)
    );
    expect(delUser.status).toBe(403);

    const listUsers = await app.request(
      '/api/users',
      {
        headers: { Cookie: petugasCookie },
      },
      makeEnv(users)
    );
    expect(listUsers.status).toBe(403);
  });

  it('menolak request lintas situs (CSRF) dengan 403, bukan 500', async () => {
    const users = createUsersFixture();
    const superCookie = await makeAuthCookie(users[0]);
    const res = await app.request(
      '/api/transactions/1',
      {
        method: 'DELETE',
        headers: {
          Cookie: superCookie,
          Origin: 'https://evil.example',
        },
      },
      makeEnv(users)
    );
    expect(res.status).toBe(403);
  });

  it('mengizinkan rotasi password Irmashid sendiri dengan token_version & menolak akses lain', async () => {
    const oldHash = await hashPassword('PasswordLama#2026');
    const users = createUsersFixture(oldHash);
    const env = makeEnv(users);
    const irmashidCookie = await makeAuthCookie(users[0]);
    const admin2Cookie = await makeAuthCookie(users[3]);
    const irmashidStepUp = await signTestStepUpToken({ id: users[0].id, tv: users[0].token_version }, { secret: TEST_SECRET });
    const admin2StepUp = await signTestStepUpToken({ id: users[3].id, tv: users[3].token_version }, { secret: TEST_SECRET });

    // Superadmin lain tidak boleh mengubah/mereset password Irmashid
    const otherAdminRes = await app.request(
      '/api/users/1',
      {
        method: 'PUT',
        headers: {
          Cookie: admin2Cookie,
          'X-Step-Up-Token': admin2StepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'Irmashid',
          fullName: 'IRMASHID',
          currentPassword: 'PasswordLama#2026',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(otherAdminRes.status).toBe(403);

    // Hapus dan ubah role Irmashid tetap diblokir
    const delProtected = await app.request(
      '/api/users/1',
      {
        method: 'DELETE',
        headers: { Cookie: admin2Cookie, 'X-Step-Up-Token': admin2StepUp, Origin: 'http://localhost' },
      },
      env
    );
    expect(delProtected.status).toBe(403);

    const roleProtected = await app.request(
      '/api/users/1/role',
      {
        method: 'PATCH',
        headers: {
          Cookie: admin2Cookie,
          'X-Step-Up-Token': admin2StepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: 'petugas' }),
      },
      env
    );
    expect(roleProtected.status).toBe(403);

    // Irmashid sendiri tidak boleh mengganti username
    const renameRes = await app.request(
      '/api/users/1',
      {
        method: 'PUT',
        headers: {
          Cookie: irmashidCookie,
          'X-Step-Up-Token': irmashidStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'bukan_irmashid',
          fullName: 'IRMASHID',
          currentPassword: 'PasswordLama#2026',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(renameRes.status).toBe(403);

    // Tanpa password lama ditolak 400
    const missingCurrentRes = await app.request(
      '/api/users/1',
      {
        method: 'PUT',
        headers: {
          Cookie: irmashidCookie,
          'X-Step-Up-Token': irmashidStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'Irmashid',
          fullName: 'IRMASHID',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(missingCurrentRes.status).toBe(400);

    // Password lama salah ditolak 403 (bukan 401 agar UI tidak logout)
    const wrongCurrentRes = await app.request(
      '/api/users/1',
      {
        method: 'PUT',
        headers: {
          Cookie: irmashidCookie,
          'X-Step-Up-Token': irmashidStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'Irmashid',
          fullName: 'IRMASHID',
          currentPassword: 'PasswordSalah123',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(wrongCurrentRes.status).toBe(403);

    // Password lama benar -> 200, token_version naik, cookie lama dicabut (401), cookie baru aktif (200)
    const rotateRes = await app.request(
      '/api/users/1',
      {
        method: 'PUT',
        headers: {
          Cookie: irmashidCookie,
          'X-Step-Up-Token': irmashidStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'Irmashid',
          fullName: 'IRMASHID',
          currentPassword: 'PasswordLama#2026',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(rotateRes.status).toBe(200);
    expect(users[0].token_version).toBe(1);
    const freshCookie = extractSessionCookie(rotateRes);
    expect(freshCookie).toContain('zis_session=');

    const oldDeviceRes = await app.request(
      '/api/auth/me',
      { headers: { Cookie: irmashidCookie } },
      env
    );
    expect(oldDeviceRes.status).toBe(401);

    const currentDeviceRes = await app.request(
      '/api/auth/me',
      { headers: { Cookie: freshCookie } },
      env
    );
    expect(currentDeviceRes.status).toBe(200);
  });

  it('mengirim header Cache-Control: no-store pada endpoint API privat', async () => {
    const users = createUsersFixture();
    const superCookie = await makeAuthCookie(users[0]);
    const env = makeEnv(users);

    for (const path of ['/api/auth/me', '/api/transactions', '/api/users']) {
      const res = await app.request(path, { headers: { Cookie: superCookie } }, env);
      expect(res.headers.get('Cache-Control'), path).toBe('no-store');
    }
  });
});
