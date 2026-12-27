import { describe, expect, it } from 'vitest';
import { sign } from 'hono/jwt';
import { app } from '../server/app';
import { hashPassword } from '../server/lib/password';
import type { Bindings } from '../server/types';
import {
  TEST_JWT_SECRET,
  type MockSessionRow,
  toSessionRawRow,
} from './helpers/auth';

interface MockUser {
  id: number;
  username: string;
  password_hash: string;
  full_name: string;
  role: 'superadmin' | 'petugas' | 'demo';
  token_version: number;
  created_at: string;
}

function createSessionMockD1(initialUsers: MockUser[]) {
  const users = new Map<number, MockUser>(initialUsers.map((u) => [u.id, { ...u }]));
  const sessions = new Map<string, MockSessionRow>();
  const attempts = new Map<string, { attempt_key: string; failed_count: number; locked_until: string | null; updated_at: string }>();

  const execStmt = (query: string, vals: unknown[]) => {
    const lower = query.toLowerCase().trim();
    if (lower.startsWith('insert into login_attempts')) {
      const [key, nowIso] = vals as [string, string];
      const row = { attempt_key: key, failed_count: 1, locked_until: null, updated_at: nowIso };
      attempts.set(key, row);
      return [row];
    }
    if (lower.startsWith('update login_attempts') || lower.startsWith('delete from login_attempts')) {
      return [];
    }
    if (lower.startsWith('insert into "sessions"')) {
      const [id, userId, createdAt, lastSeenAt, expiresAt, revokedAt] = vals as [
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
      const revokedAt = vals[0] as string;
      const targetId = vals[1];
      const userId = vals[2];
      if (typeof targetId === 'string') {
        const s = sessions.get(targetId);
        if (s && s.user_id === userId && s.revoked_at === null) {
          s.revoked_at = revokedAt;
        }
      } else {
        const uid = targetId as number;
        for (const s of sessions.values()) {
          if (s.user_id === uid && s.revoked_at === null) {
            s.revoked_at = revokedAt;
          }
        }
      }
      return [];
    }
    if (lower.startsWith('update "sessions"') && lower.includes('last_seen_at')) {
      const [lastSeenAt, sid] = vals as [string, string];
      const s = sessions.get(sid);
      if (s) s.last_seen_at = lastSeenAt;
      return [];
    }
    if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
      const sid = String(vals[0] ?? '');
      const s = sessions.get(sid);
      return s ? [toSessionRawRow(s)] : [];
    }
    if (lower.includes('from "users"') && lower.includes('lower("users"."username") = ?')) {
      const key = String(vals[0] ?? '').toLowerCase();
      for (const u of users.values()) {
        if (u.username.toLowerCase() === key) {
          return [[u.id, u.username, u.password_hash, u.full_name, u.role, u.token_version, u.created_at]];
        }
      }
      return [];
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
      const id = vals[0] as number;
      const u = users.get(id);
      if (!u) return [];
      return [[u.id, u.username, u.full_name, u.role, u.token_version]];
    }
    return [];
  };

  const makePrepared = (query: string) => {
    let vals: unknown[] = [];
    const stmt = {
      query,
      getBound: () => vals,
      bind: (...v: unknown[]) => {
        vals = v;
        return stmt;
      },
      raw: async () => execStmt(query, vals),
      all: async () => ({ results: execStmt(query, vals), success: true, meta: {} }),
      first: async () => execStmt(query, vals)[0] ?? null,
      run: async () => {
        execStmt(query, vals);
        return { results: [], success: true, meta: {} };
      },
    };
    return stmt;
  };

  const db = {
    prepare: (q: string) => makePrepared(q),
    batch: async (stmts: Array<{ query: string; getBound: () => unknown[] }>) =>
      stmts.map((s) => ({ results: execStmt(s.query, s.getBound()), success: true, meta: {} })),
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return { db, sessions };
}

function getCookiePair(res: Response, name: string): string {
  const cookies = res.headers.getSetCookie?.() ?? [];
  return cookies.map((c) => c.split(';')[0]).find((c) => c.startsWith(`${name}=`)) ?? '';
}

describe('Sesi server-side, logout, idle timeout, dan atribut cookie', () => {
  it('login membuat sesi server-side, logout mencabut hanya sesi tersebut, sesi perangkat lain tetap valid', async () => {
    const hash = await hashPassword('PasswordKuatBanget#2026');
    const { db, sessions } = createSessionMockD1([
      {
        id: 1,
        username: 'petugas1',
        password_hash: hash,
        full_name: 'Petugas Satu',
        role: 'petugas',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };

    const login1 = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ username: 'petugas1', password: 'PasswordKuatBanget#2026' }),
      },
      env
    );
    const login2 = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ username: 'petugas1', password: 'PasswordKuatBanget#2026' }),
      },
      env
    );

    expect(login1.status).toBe(200);
    expect(login2.status).toBe(200);
    expect(sessions.size).toBe(2);

    const cookie1 = getCookiePair(login1, 'zis_session');
    const cookie2 = getCookiePair(login2, 'zis_session');

    // Logout perangkat 1
    const logoutRes = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { Cookie: cookie1, Origin: 'http://localhost' } },
      env
    );
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get('Clear-Site-Data')).toBe('"cache"');

    // Cookie lama perangkat 1 harus 401
    const me1 = await app.request('/api/auth/me', { headers: { Cookie: cookie1 } }, env);
    expect(me1.status).toBe(401);

    // Perangkat 2 tetap valid
    const me2 = await app.request('/api/auth/me', { headers: { Cookie: cookie2 } }, env);
    expect(me2.status).toBe(200);
  });

  it('menolak token tanpa sid, sid tidak ada, sid milik user lain, expired, atau idle > 10 menit', async () => {
    const { db, sessions } = createSessionMockD1([
      {
        id: 1,
        username: 'petugas1',
        password_hash: 'unused',
        full_name: 'Petugas Satu',
        role: 'petugas',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };
    const now = Date.now();

    // Token tanpa sid
    const noSidToken = await sign(
      { id: 1, username: 'petugas1', fullName: 'Petugas Satu', role: 'petugas', tv: 0, exp: Math.floor(now / 1000) + 3600 },
      TEST_JWT_SECRET,
      'HS256'
    );
    expect(
      (await app.request('/api/auth/me', { headers: { Cookie: `zis_session=${noSidToken}` } }, env)).status
    ).toBe(401);

    // sid milik user lain
    sessions.set('sid-other', {
      id: 'sid-other',
      user_id: 99,
      created_at: new Date(now).toISOString(),
      last_seen_at: new Date(now).toISOString(),
      expires_at: new Date(now + 3600_000).toISOString(),
      revoked_at: null,
    });
    const wrongOwnerToken = await sign(
      { id: 1, username: 'petugas1', fullName: 'Petugas Satu', role: 'petugas', tv: 0, sid: 'sid-other', exp: Math.floor(now / 1000) + 3600 },
      TEST_JWT_SECRET,
      'HS256'
    );
    expect(
      (await app.request('/api/auth/me', { headers: { Cookie: `zis_session=${wrongOwnerToken}` } }, env)).status
    ).toBe(401);

    // idle > 10 menit
    sessions.set('sid-idle', {
      id: 'sid-idle',
      user_id: 1,
      created_at: new Date(now - 20 * 60_000).toISOString(),
      last_seen_at: new Date(now - 11 * 60_000).toISOString(),
      expires_at: new Date(now + 3600_000).toISOString(),
      revoked_at: null,
    });
    const idleToken = await sign(
      { id: 1, username: 'petugas1', fullName: 'Petugas Satu', role: 'petugas', tv: 0, sid: 'sid-idle', exp: Math.floor(now / 1000) + 3600 },
      TEST_JWT_SECRET,
      'HS256'
    );
    expect(
      (await app.request('/api/auth/me', { headers: { Cookie: `zis_session=${idleToken}` } }, env)).status
    ).toBe(401);
    expect(sessions.get('sid-idle')?.revoked_at).toBeTruthy();

    // expires_at sudah lewat
    sessions.set('sid-exp', {
      id: 'sid-exp',
      user_id: 1,
      created_at: new Date(now - 3600_000).toISOString(),
      last_seen_at: new Date(now).toISOString(),
      expires_at: new Date(now - 1000).toISOString(),
      revoked_at: null,
    });
    const expToken = await sign(
      { id: 1, username: 'petugas1', fullName: 'Petugas Satu', role: 'petugas', tv: 0, sid: 'sid-exp', exp: Math.floor(now / 1000) + 3600 },
      TEST_JWT_SECRET,
      'HS256'
    );
    expect(
      (await app.request('/api/auth/me', { headers: { Cookie: `zis_session=${expToken}` } }, env)).status
    ).toBe(401);
  });

  it('logout tanpa cookie atau token rusak tetap 200 dan menghapus cookie', async () => {
    const { db } = createSessionMockD1([]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };

    const res1 = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { Origin: 'http://localhost' } },
      env
    );
    expect(res1.status).toBe(200);
    expect(res1.headers.get('Set-Cookie')).toContain('zis_session=;');

    const res2 = await app.request(
      '/api/auth/logout',
      { method: 'POST', headers: { Cookie: 'zis_session=rusak', Origin: 'http://localhost' } },
      env
    );
    expect(res2.status).toBe(200);
    expect(res2.headers.get('Set-Cookie')).toContain('zis_session=;');
  });

  it('di produksi memakai cookie __Host-zis_session dengan Secure, HttpOnly, SameSite=Lax, Path=/, tanpa Domain', async () => {
    const hash = await hashPassword('PasswordKuatBanget#2026');
    const { db } = createSessionMockD1([
      {
        id: 1,
        username: 'petugas1',
        password_hash: hash,
        full_name: 'Petugas Satu',
        role: 'petugas',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const prodEnv: Bindings = {
      DB: db,
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'production',
      APP_ORIGIN: 'https://zis.example.org',
    };

    const res = await app.request(
      'https://zis.example.org/api/auth/login',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '203.0.113.10',
          Origin: 'https://zis.example.org',
        },
        body: JSON.stringify({ username: 'petugas1', password: 'PasswordKuatBanget#2026' }),
      },
      prodEnv
    );
    expect(res.status).toBe(200);
    const setCookie = res.headers.get('Set-Cookie') ?? '';
    expect(setCookie).toContain('__Host-zis_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).not.toContain('Domain=');
  });
});
