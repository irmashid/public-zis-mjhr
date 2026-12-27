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

function createMockD1(
  mockUsers: MockUserRow[],
  audits: Array<{ action: string; afterJson: string | null }> = []
): D1Database {
  const sessions = new Map<string, ReturnType<typeof createActiveSessionRow>>();
  const attempts = new Map<string, { failed_count: number; locked_until: string | null }>();
  for (const u of mockUsers) {
    const s = createActiveSessionRow(u.id);
    sessions.set(s.id, s);
  }

  const execQuery = (query: string, boundValues: unknown[]) => {
    const lower = query.toLowerCase();

    if (lower.startsWith('insert into login_attempts')) {
      const [key, , , , , maxFailures, lockUntilIso] = boundValues as [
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
      const nextCount = existing ? existing.failed_count + 1 : 1;
      const lockedUntil = nextCount >= maxFailures ? lockUntilIso : null;
      attempts.set(key, { failed_count: nextCount, locked_until: lockedUntil });
      return [{ attempt_key: key, failed_count: nextCount, locked_until: lockedUntil }];
    }

    if (lower.startsWith('delete from login_attempts')) {
      attempts.delete(boundValues[0] as string);
      return [];
    }

    if (lower.startsWith('insert into "audit_logs"')) {
      audits.push({
        action: String(boundValues[3] ?? ''),
        afterJson: (boundValues[7] as string | null) ?? null,
      });
      return [];
    }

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

    if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
      const sid = String(boundValues[0] ?? '');
      const s = sessions.get(sid);
      return s ? [toSessionRawRow(s)] : [];
    }

    // Update user returning
    if (lower.startsWith('update "users"') && lower.includes('returning')) {
      const username = boundValues[0] as string;
      const fullName = boundValues[1] as string;
      const hasPasswordUpdate = lower.includes('"password_hash" = ?');

      if (hasPasswordUpdate) {
        const passwordHash = boundValues[2] as string;
        const tokenVersion = boundValues[3] as number;
        const id = boundValues[4] as number;
        const found = mockUsers.find((u) => u.id === id);
        if (!found) return [];
        found.username = username;
        found.full_name = fullName;
        found.password_hash = passwordHash;
        found.token_version = tokenVersion;
        return [[found.id, found.username, found.full_name, found.role, found.token_version, found.created_at]];
      } else {
        const id = boundValues[2] as number;
        const found = mockUsers.find((u) => u.id === id);
        if (!found) return [];
        found.username = username;
        found.full_name = fullName;
        return [[found.id, found.username, found.full_name, found.role, found.token_version, found.created_at]];
      }
    }

    // Duplicate username check
    if (lower.includes('from "users"') && lower.includes('lower("users"."username") = ?')) {
      const normalized = String(boundValues[0]).toLowerCase();
      const excludeId = boundValues[1] as number;
      const dup = mockUsers.find((u) => u.username.toLowerCase() === normalized && u.id !== excludeId);
      return dup ? [[dup.id]] : [];
    }

    // Lookup by id
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
      const id = boundValues[0] as number;
      const found = mockUsers.find((u) => u.id === id);
      if (!found) return [];
      // Actor password hash only query
      if (lower.startsWith('select "password_hash" from "users"')) {
        return [[found.password_hash]];
      }
      // Target user query with password hash
      if (lower.includes('"password_hash"')) {
        return [[found.id, found.username, found.full_name, found.role, found.password_hash, found.token_version]];
      }
      // Auth middleware query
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

async function makeAuthCookie(user: MockUserRow): Promise<string> {
  return signTestSessionCookie(
    {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
      tv: user.token_version,
    },
    { secret: TEST_SECRET }
  );
}

function extractSessionCookie(res: Response): string {
  const setCookies = res.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(';')[0]).find((c) => c.startsWith('zis_session=')) ?? '';
}

describe('Re-autentikasi wajib saat ganti password akun non-protected', () => {
  async function setupFixture() {
    const adminHash = await hashPassword('PasswordAdmin#2026');
    const targetHash = await hashPassword('PasswordTarget#2026');
    const audits: Array<{ action: string; afterJson: string | null }> = [];
    const users: MockUserRow[] = [
      {
        id: 10,
        username: 'admin_biasa',
        full_name: 'Admin Biasa',
        role: 'superadmin',
        token_version: 0,
        password_hash: adminHash,
        created_at: '2026-01-01 00:00:00',
      },
      {
        id: 11,
        username: 'petugas_uji',
        full_name: 'Petugas Uji',
        role: 'petugas',
        token_version: 0,
        password_hash: targetHash,
        created_at: '2026-01-01 00:00:00',
      },
    ];
    const env: Bindings = {
      DB: createMockD1(users, audits),
      JWT_SECRET: TEST_SECRET,
      APP_ENV: 'development',
    };
    const adminCookie = await makeAuthCookie(users[0]);
    const adminStepUp = await signTestStepUpToken(
      { id: users[0].id, tv: users[0].token_version },
      { secret: TEST_SECRET }
    );
    return { users, env, adminCookie, adminStepUp, audits };
  }

  it('superadmin non-Irmashid mengganti password sendiri wajib konfirmasi password saat ini', async () => {
    const { users, env, adminCookie, adminStepUp } = await setupFixture();

    // Tanpa currentPassword -> 400
    const missingRes = await app.request(
      '/api/users/10',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'admin_biasa',
          fullName: 'Admin Biasa',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(missingRes.status).toBe(400);
    const missingBody = (await missingRes.json()) as { error: string };
    expect(missingBody.error).toBe('Konfirmasi password Anda wajib diisi untuk mengganti password.');

    // Password salah -> 403
    const wrongRes = await app.request(
      '/api/users/10',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'admin_biasa',
          fullName: 'Admin Biasa',
          currentPassword: 'PasswordSalah123',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(wrongRes.status).toBe(403);
    const wrongBody = (await wrongRes.json()) as { error: string };
    expect(wrongBody.error).toBe('Konfirmasi password tidak sesuai.');
    expect(users[0].token_version).toBe(0);

    // Password benar -> 200, token_version naik, cookie baru diterbitkan
    const okRes = await app.request(
      '/api/users/10',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'admin_biasa',
          fullName: 'Admin Biasa',
          currentPassword: 'PasswordAdmin#2026',
          password: 'PasswordBaru#2026',
        }),
      },
      env
    );
    expect(okRes.status).toBe(200);
    expect(users[0].token_version).toBe(1);

    const freshCookie = extractSessionCookie(okRes);
    expect(freshCookie).toContain('zis_session=');

    const oldSessionCheck = await app.request('/api/auth/me', { headers: { Cookie: adminCookie } }, env);
    expect(oldSessionCheck.status).toBe(401);

    const newSessionCheck = await app.request('/api/auth/me', { headers: { Cookie: freshCookie } }, env);
    expect(newSessionCheck.status).toBe(200);
  });

  it('superadmin mengganti password user lain wajib menyertakan password dirinya (bukan target)', async () => {
    const { users, env, adminCookie, adminStepUp } = await setupFixture();

    // Menggunakan password target -> 403
    const withTargetPassword = await app.request(
      '/api/users/11',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'petugas_uji',
          fullName: 'Petugas Uji',
          currentPassword: 'PasswordTarget#2026',
          password: 'PasswordBaruTarget#2026',
        }),
      },
      env
    );
    expect(withTargetPassword.status).toBe(403);
    expect(users[1].token_version).toBe(0);

    // Menggunakan password aktor (superadmin) -> 200
    const withActorPassword = await app.request(
      '/api/users/11',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'petugas_uji',
          fullName: 'Petugas Uji',
          currentPassword: 'PasswordAdmin#2026',
          password: 'PasswordBaruTarget#2026',
        }),
      },
      env
    );
    expect(withActorPassword.status).toBe(200);
    expect(users[1].token_version).toBe(1);
    expect(users[0].token_version).toBe(0);
  });

  it('mengubah fullName saja tanpa password tetap 200 tanpa konfirmasi', async () => {
    const { users, env, adminCookie, adminStepUp } = await setupFixture();

    const res = await app.request(
      '/api/users/11',
      {
        method: 'PUT',
        headers: {
          Cookie: adminCookie,
          'X-Step-Up-Token': adminStepUp,
          Origin: 'http://localhost',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: 'petugas_uji',
          fullName: 'Petugas Uji Updated',
        }),
      },
      env
    );
    expect(res.status).toBe(200);
    expect(users[1].full_name).toBe('Petugas Uji Updated');
    expect(users[1].token_version).toBe(0);
  });

  it('request berulang saat konfirmasi password terkunci tetap 429 dan hanya menulis satu audit locked', async () => {
    const { env, adminCookie, adminStepUp, audits } = await setupFixture();

    for (let i = 1; i <= 4; i++) {
      const r = await app.request(
        '/api/users/11',
        {
          method: 'PUT',
          headers: {
            Cookie: adminCookie,
            'X-Step-Up-Token': adminStepUp,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: 'petugas_uji',
            fullName: 'Petugas Uji',
            currentPassword: `PasswordSalah-${i}`,
            password: 'PasswordBaruTarget#2026',
          }),
        },
        env
      );
      expect(r.status).toBe(403);
    }

    for (let i = 5; i <= 8; i++) {
      const r = await app.request(
        '/api/users/11',
        {
          method: 'PUT',
          headers: {
            Cookie: adminCookie,
            'X-Step-Up-Token': adminStepUp,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: 'petugas_uji',
            fullName: 'Petugas Uji',
            currentPassword: `PasswordSalah-${i}`,
            password: 'PasswordBaruTarget#2026',
          }),
        },
        env
      );
      expect(r.status).toBe(429);
    }

    const lockedAudits = audits.filter(
      (a) => a.action === 'auth.step_up_failed' && a.afterJson && JSON.parse(a.afterJson).locked === true
    );
    expect(lockedAudits).toHaveLength(1);
    const invalidAudits = audits.filter(
      (a) => a.action === 'auth.step_up_failed' && a.afterJson && JSON.parse(a.afterJson).reason === 'invalid_actor_password'
    );
    expect(invalidAudits).toHaveLength(4);
  });
});
