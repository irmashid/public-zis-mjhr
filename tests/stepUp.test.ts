import { describe, expect, it } from 'vitest';
import { app } from '../server/app';
import { hashPassword } from '../server/lib/password';
import type { Bindings } from '../server/types';
import {
  TEST_JWT_SECRET,
  createActiveSessionRow,
  signTestSessionCookie,
  signTestStepUpToken,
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

interface AttemptRow {
  attempt_key: string;
  failed_count: number;
  locked_until: string | null;
  updated_at: string;
}

function createStepUpMockD1(initialUsers: MockUser[], audits: Array<{ action: string; afterJson: string | null }> = []) {
  const users = new Map(initialUsers.map((u) => [u.id, { ...u }]));
  const sessions = new Map(initialUsers.map((u) => [`test-sid-${u.id}`, createActiveSessionRow(u.id)]));
  const attempts = new Map<string, AttemptRow>();
  const settings = [{ id: 1, hijri_year: '1448 H', money_per_muzakki: 50000, rice_per_muzakki: 3.5, updated_at: new Date().toISOString() }];

  const execQuery = (query: string, vals: unknown[]) => {
    const lower = query.toLowerCase().trim();
    if (lower.startsWith('insert into login_attempts')) {
      const [key, nowIso, , , , maxFailures, lockUntilIso] = vals as [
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
      const row: AttemptRow = { attempt_key: key, failed_count: nextCount, locked_until: lockedUntil, updated_at: nowIso };
      attempts.set(key, row);
      return [row];
    }
    if (lower.startsWith('delete from login_attempts')) {
      attempts.delete(vals[0] as string);
      return [];
    }
    if (lower.startsWith('insert into "audit_logs"')) {
      audits.push({
        action: String(vals[3] ?? ''),
        afterJson: (vals[7] as string | null) ?? null,
      });
      return [];
    }
    if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
      const s = sessions.get(String(vals[0] ?? ''));
      return s ? [toSessionRawRow(s)] : [];
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
      const u = users.get(vals[0] as number);
      if (!u) return [];
      if (lower.startsWith('select "password_hash" from "users"')) return [[u.password_hash]];
      return [[u.id, u.username, u.full_name, u.role, u.token_version]];
    }
    if (lower.startsWith('update "zakat_settings"')) {
      settings[0].money_per_muzakki = vals[1] as number;
      return [[settings[0].id, settings[0].hijri_year, settings[0].money_per_muzakki, settings[0].rice_per_muzakki, settings[0].updated_at]];
    }
    if (lower.includes('from "zakat_settings"')) {
      return [[settings[0].id, settings[0].hijri_year, settings[0].money_per_muzakki, settings[0].rice_per_muzakki, settings[0].updated_at]];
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
      raw: async () => execQuery(query, vals),
      all: async () => ({ results: execQuery(query, vals), success: true, meta: {} }),
      first: async () => execQuery(query, vals)[0] ?? null,
      run: async () => {
        execQuery(query, vals);
        return { results: [], success: true, meta: {} };
      },
    };
    return stmt;
  };

  return {
    prepare: (q: string) => makePrepared(q),
    batch: async (stmts: Array<{ query: string; getBound: () => unknown[] }>) =>
      stmts.map((s) => ({ results: execQuery(s.query, s.getBound()), success: true, meta: {} })),
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;
}

describe('Step-up re-authentication & rate limit password', () => {
  it('menolak mutasi kritis tanpa X-Step-Up-Token dengan 403 STEP_UP_REQUIRED dan mengizinkan dengan token valid', async () => {
    const hash = await hashPassword('PasswordAdminKuat#2026');
    const env: Bindings = {
      DB: createStepUpMockD1([
        {
          id: 1,
          username: 'Irmashid',
          password_hash: hash,
          full_name: 'IRMASHID',
          role: 'superadmin',
          token_version: 0,
          created_at: new Date().toISOString(),
        },
      ]),
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'development',
    };
    const cookie = await signTestSessionCookie({
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 0,
    });

    const missing = await app.request(
      '/api/settings',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: 'http://localhost' },
        body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 55000, ricePerMuzakki: 3.5 }),
      },
      env
    );
    expect(missing.status).toBe(403);
    expect(((await missing.json()) as { code?: string }).code).toBe('STEP_UP_REQUIRED');

    const stepUpRes = await app.request(
      '/api/auth/step-up',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: 'http://localhost' },
        body: JSON.stringify({ password: 'PasswordAdminKuat#2026' }),
      },
      env
    );
    expect(stepUpRes.status).toBe(200);
    const { stepUpToken, expiresIn } = (await stepUpRes.json()) as {
      stepUpToken: string;
      expiresIn: number;
    };
    expect(stepUpToken).toBeTruthy();
    expect(expiresIn).toBe(300);

    const ok = await app.request(
      '/api/settings',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          'X-Step-Up-Token': stepUpToken,
          Origin: 'http://localhost',
        },
        body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 55000, ricePerMuzakki: 3.5 }),
      },
      env
    );
    expect(ok.status).toBe(200);
  });

  it('menolak step-up token untuk user/sesi/tv/purpose salah atau kedaluwarsa', async () => {
    const env: Bindings = {
      DB: createStepUpMockD1([
        {
          id: 1,
          username: 'Irmashid',
          password_hash: 'unused',
          full_name: 'IRMASHID',
          role: 'superadmin',
          token_version: 2,
          created_at: new Date().toISOString(),
        },
      ]),
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'development',
    };
    const cookie = await signTestSessionCookie({
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 2,
    });

    const invalidTokens = [
      await signTestStepUpToken({ id: 99, sid: 'test-sid-1', tv: 2 }),
      await signTestStepUpToken({ id: 1, sid: 'wrong-sid', tv: 2 }),
      await signTestStepUpToken({ id: 1, sid: 'test-sid-1', tv: 1 }),
      await signTestStepUpToken({ id: 1, sid: 'test-sid-1', tv: 2 }, { purpose: 'other' }),
      await signTestStepUpToken({ id: 1, sid: 'test-sid-1', tv: 2 }, { expOffsetSec: -10 }),
    ];

    for (const bad of invalidTokens) {
      const res = await app.request(
        '/api/settings',
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookie,
            'X-Step-Up-Token': bad,
            Origin: 'http://localhost',
          },
          body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 55000, ricePerMuzakki: 3.5 }),
        },
        env
      );
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code?: string }).code).toBe('STEP_UP_REQUIRED');
    }
  });

  it('membatasi percobaan POST /api/auth/step-up gagal per user (5x -> 429) tanpa mengunci user lain', async () => {
    const hash1 = await hashPassword('PasswordUserSatu#2026');
    const hash2 = await hashPassword('PasswordUserDua#2026');
    const audits: Array<{ action: string; afterJson: string | null }> = [];
    const env: Bindings = {
      DB: createStepUpMockD1([
        {
          id: 1,
          username: 'admin1',
          password_hash: hash1,
          full_name: 'Admin Satu',
          role: 'superadmin',
          token_version: 0,
          created_at: new Date().toISOString(),
        },
        {
          id: 2,
          username: 'admin2',
          password_hash: hash2,
          full_name: 'Admin Dua',
          role: 'superadmin',
          token_version: 0,
          created_at: new Date().toISOString(),
        },
      ], audits),
      JWT_SECRET: TEST_JWT_SECRET,
      APP_ENV: 'development',
    };

    const cookie1 = await signTestSessionCookie({
      id: 1,
      username: 'admin1',
      fullName: 'Admin Satu',
      role: 'superadmin',
      tv: 0,
    });
    const cookie2 = await signTestSessionCookie({
      id: 2,
      username: 'admin2',
      fullName: 'Admin Dua',
      role: 'superadmin',
      tv: 0,
    });

    for (let i = 1; i <= 4; i++) {
      const r = await app.request(
        '/api/auth/step-up',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1, Origin: 'http://localhost' },
          body: JSON.stringify({ password: `Salah-${i}` }),
        },
        env
      );
      expect(r.status).toBe(403);
    }

    const locked = await app.request(
      '/api/auth/step-up',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie1, Origin: 'http://localhost' },
        body: JSON.stringify({ password: 'Salah-5' }),
      },
      env
    );
    expect(locked.status).toBe(429);

    // Request lanjutan saat akun terkunci tetap 429, namun audit locked hanya ditulis sekali.
    for (let i = 6; i <= 8; i++) {
      const repeatLocked = await app.request(
        '/api/auth/step-up',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie1, Origin: 'http://localhost' },
          body: JSON.stringify({ password: `Salah-${i}` }),
        },
        env
      );
      expect(repeatLocked.status).toBe(429);
    }

    const lockedAudits = audits.filter(
      (a) => a.action === 'auth.step_up_failed' && a.afterJson && JSON.parse(a.afterJson).locked === true
    );
    expect(lockedAudits).toHaveLength(1);

    // User 2 tidak terkunci
    const okUser2 = await app.request(
      '/api/auth/step-up',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie2, Origin: 'http://localhost' },
        body: JSON.stringify({ password: 'PasswordUserDua#2026' }),
      },
      env
    );
    expect(okUser2.status).toBe(200);
  });
});
