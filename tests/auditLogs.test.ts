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

interface AuditRow {
  id: number;
  actor_id: number | null;
  actor_username: string;
  actor_role: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  before_json: string | null;
  after_json: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

interface SettingRow {
  id: number;
  hijri_year: string;
  money_per_muzakki: number;
  rice_per_muzakki: number;
  updated_at: string;
}

interface UserRow {
  id: number;
  username: string;
  password_hash: string;
  full_name: string;
  role: 'superadmin' | 'petugas' | 'demo';
  token_version: number;
  created_at: string;
}

function createAuditTestMockD1(initialUsers: UserRow[], initialSettings: SettingRow[] = []) {
  const users = initialUsers.map((u) => ({ ...u }));
  const settings = initialSettings.map((s) => ({ ...s }));
  const audits: AuditRow[] = [];
  const sessions = new Map(users.map((u) => [`test-sid-${u.id}`, createActiveSessionRow(u.id)]));
  let nextAuditId = 1;
  let nextSettingId = Math.max(0, ...settings.map((s) => s.id)) + 1;
  let nextUserId = Math.max(0, ...users.map((u) => u.id)) + 1;

  const execQuery = (query: string, vals: unknown[]) => {
    const lower = query.toLowerCase().trim();

    if (lower.startsWith('insert into login_attempts')) {
      return [{ attempt_key: vals[0], failed_count: 1, locked_until: null, updated_at: vals[1] }];
    }
    if (lower.startsWith('update login_attempts') || lower.startsWith('delete from login_attempts')) {
      return [];
    }

    if (lower.startsWith('insert into "sessions"')) {
      sessions.set(vals[0] as string, {
        id: vals[0] as string,
        user_id: vals[1] as number,
        created_at: vals[2] as string,
        last_seen_at: vals[3] as string,
        expires_at: vals[4] as string,
        revoked_at: null,
      });
      return [];
    }
    if (lower.startsWith('update "sessions"')) {
      return [];
    }
    if (lower.includes('from "sessions"') && lower.includes('where "sessions"."id" = ?')) {
      const s = sessions.get(String(vals[0] ?? ''));
      return s ? [toSessionRawRow(s)] : [];
    }

    if (lower.startsWith('insert into "audit_logs"')) {
      const row: AuditRow = {
        id: nextAuditId++,
        actor_id: vals[0] as number | null,
        actor_username: vals[1] as string,
        actor_role: vals[2] as string,
        action: vals[3] as string,
        entity_type: vals[4] as string | null,
        entity_id: vals[5] !== undefined && vals[5] !== null ? String(vals[5]) : null,
        before_json: vals[6] as string | null,
        after_json: vals[7] as string | null,
        ip: vals[8] as string | null,
        user_agent: vals[9] as string | null,
        created_at: vals[10] as string,
      };
      audits.push(row);
      return [
        [
          row.id,
          row.actor_id,
          row.actor_username,
          row.actor_role,
          row.action,
          row.entity_type,
          row.entity_id,
          row.before_json,
          row.after_json,
          row.ip,
          row.user_agent,
          row.created_at,
        ],
      ];
    }

    if (lower.startsWith('insert into audit_logs')) {
      const isRoleChange = lower.includes("'user.role_change'");
      const row: AuditRow = {
        id: nextAuditId++,
        actor_id: vals[0] as number | null,
        actor_username: vals[1] as string,
        actor_role: vals[2] as string,
        action: isRoleChange ? 'user.role_change' : 'user.delete',
        entity_type: 'user',
        entity_id: String(vals[3]),
        before_json: vals[4] as string | null,
        after_json: isRoleChange ? (vals[5] as string | null) : null,
        ip: (isRoleChange ? vals[6] : vals[5]) as string | null,
        user_agent: (isRoleChange ? vals[7] : vals[6]) as string | null,
        created_at: (isRoleChange ? vals[8] : vals[7]) as string,
      };
      audits.push(row);
      return [];
    }

    if (lower.includes('from "audit_logs"')) {
      if (lower.includes('count(*)')) return [[audits.length]];
      return [...audits]
        .reverse()
        .map((r) => [
          r.id,
          r.actor_id,
          r.actor_username,
          r.actor_role,
          r.action,
          r.entity_type,
          r.entity_id,
          r.before_json,
          r.after_json,
          r.ip,
          r.user_agent,
          r.created_at,
        ]);
    }

    if (lower.startsWith('insert into "zakat_settings"')) {
      const row: SettingRow = {
        id: nextSettingId++,
        hijri_year: vals[0] as string,
        money_per_muzakki: vals[1] as number,
        rice_per_muzakki: vals[2] as number,
        updated_at: new Date().toISOString(),
      };
      settings.push(row);
      return [[row.id, row.hijri_year, row.money_per_muzakki, row.rice_per_muzakki, row.updated_at]];
    }
    if (lower.startsWith('update "zakat_settings"')) {
      const target = settings.find((s) => s.id === (vals[3] as number));
      if (!target) return [];
      target.hijri_year = vals[0] as string;
      target.money_per_muzakki = vals[1] as number;
      target.rice_per_muzakki = vals[2] as number;
      return [[target.id, target.hijri_year, target.money_per_muzakki, target.rice_per_muzakki, target.updated_at]];
    }
    if (lower.startsWith('delete from "zakat_settings"')) {
      const idx = settings.findIndex((s) => s.id === (vals[0] as number));
      if (idx === -1) return [];
      const [removed] = settings.splice(idx, 1);
      return [[removed.id]];
    }
    if (lower.includes('from "zakat_settings"')) {
      if (lower.includes('where "zakat_settings"."id" = ?')) {
        const s = settings.find((r) => r.id === vals[0]);
        return s ? [[s.id, s.hijri_year, s.money_per_muzakki, s.rice_per_muzakki, s.updated_at]] : [];
      }
      const sorted = [...settings].sort((a, b) => b.id - a.id);
      if (lower.startsWith('select "id" from "zakat_settings"')) {
        return sorted.slice(0, 1).map((s) => [s.id]);
      }
      return sorted.slice(0, 1).map((s) => [s.id, s.hijri_year, s.money_per_muzakki, s.rice_per_muzakki, s.updated_at]);
    }

    if (lower.startsWith('insert into "users"')) {
      const row: UserRow = {
        id: nextUserId++,
        username: vals[0] as string,
        password_hash: vals[1] as string,
        full_name: vals[2] as string,
        role: vals[3] as 'superadmin' | 'petugas' | 'demo',
        token_version: 0,
        created_at: new Date().toISOString(),
      };
      users.push(row);
      return [[row.id, row.username, row.full_name, row.role, row.created_at]];
    }
    if (lower.startsWith('update users') && lower.includes('set role = ?1')) {
      const target = users.find((u) => u.id === vals[1]);
      if (!target) return [];
      target.role = vals[0] as 'superadmin' | 'petugas' | 'demo';
      return [
        {
          id: target.id,
          username: target.username,
          fullName: target.full_name,
          role: target.role,
          createdAt: target.created_at,
        },
      ];
    }
    if (lower.startsWith('delete from users')) {
      const idx = users.findIndex((u) => u.id === vals[0]);
      if (idx === -1) return [];
      const [removed] = users.splice(idx, 1);
      return [{ id: removed.id }];
    }
    if (lower.includes('from "users"') && lower.includes('lower("users"."username") = ?')) {
      const found = users.find((u) => u.username.toLowerCase() === String(vals[0]).toLowerCase());
      if (!found) return [];
      if (lower.startsWith('select "id" from "users"')) return [[found.id]];
      return [[found.id, found.username, found.password_hash, found.full_name, found.role, found.token_version, found.created_at]];
    }
    if (lower.includes('from "users"') && lower.includes('where "users"."id" = ?')) {
      const found = users.find((u) => u.id === vals[0]);
      if (!found) return [];
      if (lower.includes('select "id", "username", "role"')) return [[found.id, found.username, found.role]];
      return [[found.id, found.username, found.full_name, found.role, found.token_version]];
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

  const db = {
    prepare: (q: string) => makePrepared(q),
    batch: async (stmts: Array<{ query: string; getBound: () => unknown[] }>) =>
      stmts.map((s) => ({ results: execQuery(s.query, s.getBound()), success: true, meta: {} })),
    exec: async () => ({ count: 0, duration: 0 }),
    dump: async () => new ArrayBuffer(0),
    withSession: () => {
      throw new Error('not implemented');
    },
  } as unknown as D1Database;

  return { db, audits };
}

describe('Audit log append-only untuk settings, users, dan auth', () => {
  it('mencatat perubahan settings (create, update, delete) ke audit_logs', async () => {
    const { db, audits } = createAuditTestMockD1(
      [
        {
          id: 1,
          username: 'Irmashid',
          password_hash: 'hash',
          full_name: 'IRMASHID',
          role: 'superadmin',
          token_version: 0,
          created_at: new Date().toISOString(),
        },
      ],
      [
        {
          id: 1,
          hijri_year: '1447 H',
          money_per_muzakki: 45000,
          rice_per_muzakki: 3.5,
          updated_at: new Date().toISOString(),
        },
      ]
    );
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };
    const cookie = await signTestSessionCookie({
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 0,
    });
    const stepUpToken = await signTestStepUpToken({ id: 1, tv: 0 });

    const createRes = await app.request(
      '/api/settings',
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookie,
          'X-Step-Up-Token': stepUpToken,
          Origin: 'http://localhost',
          'CF-Connecting-IP': '203.0.113.10',
        },
        body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 50000, ricePerMuzakki: 3.5 }),
      },
      env
    );
    expect(createRes.status).toBe(200);

    const updateRes = await app.request(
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
    expect(updateRes.status).toBe(200);

    const deleteRes = await app.request(
      '/api/settings/1',
      {
        method: 'DELETE',
        headers: { Cookie: cookie, 'X-Step-Up-Token': stepUpToken, Origin: 'http://localhost' },
      },
      env
    );
    expect(deleteRes.status).toBe(200);

    expect(audits.map((a) => a.action)).toEqual([
      'settings.create',
      'settings.update',
      'settings.delete',
    ]);
    expect(audits[0].ip).toBe('203.0.113.10');
  });

  it('mencatat user.create, user.role_change, user.delete tanpa menyimpan password/hash', async () => {
    const { db, audits } = createAuditTestMockD1([
      {
        id: 1,
        username: 'Irmashid',
        password_hash: 'super-secret-hash',
        full_name: 'IRMASHID',
        role: 'superadmin',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };
    const cookie = await signTestSessionCookie({
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 0,
    });
    const stepUpToken = await signTestStepUpToken({ id: 1, tv: 0 });

    const createRes = await app.request(
      '/api/users',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Step-Up-Token': stepUpToken, Origin: 'http://localhost' },
        body: JSON.stringify({
          username: 'petugasbaru',
          fullName: 'Petugas Baru',
          password: 'PasswordRahasia#2026',
          role: 'petugas',
        }),
      },
      env
    );
    expect(createRes.status).toBe(201);

    const roleRes = await app.request(
      '/api/users/2/role',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Step-Up-Token': stepUpToken, Origin: 'http://localhost' },
        body: JSON.stringify({ role: 'demo' }),
      },
      env
    );
    expect(roleRes.status).toBe(200);

    const deleteRes = await app.request(
      '/api/users/2',
      { method: 'DELETE', headers: { Cookie: cookie, 'X-Step-Up-Token': stepUpToken, Origin: 'http://localhost' } },
      env
    );
    expect(deleteRes.status).toBe(200);

    expect(audits.map((a) => a.action)).toEqual(['user.create', 'user.role_change', 'user.delete']);
    const serializedAll = JSON.stringify(audits);
    expect(serializedAll).not.toContain('PasswordRahasia#2026');
    expect(serializedAll).not.toContain('passwordHash');
    expect(serializedAll).not.toContain('password_hash');
  });

  it('mencatat auth.login_failed dan auth.login_success tanpa password', async () => {
    const hash = await hashPassword('PasswordBenar#2026');
    const { db, audits } = createAuditTestMockD1([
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

    const fail = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ username: 'petugas1', password: 'PasswordSalah123!' }),
      },
      env
    );
    expect(fail.status).toBe(401);

    const ok = await app.request(
      '/api/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: 'http://localhost' },
        body: JSON.stringify({ username: 'petugas1', password: 'PasswordBenar#2026' }),
      },
      env
    );
    expect(ok.status).toBe(200);

    expect(audits.map((a) => a.action)).toEqual(['auth.login_failed', 'auth.login_success']);
    expect(JSON.stringify(audits)).not.toContain('PasswordSalah123!');
    expect(JSON.stringify(audits)).not.toContain('PasswordBenar#2026');
  });

  it('GET /api/audit-logs hanya untuk superadmin dan bersifat read-only', async () => {
    const { db } = createAuditTestMockD1([
      {
        id: 1,
        username: 'Irmashid',
        password_hash: 'h',
        full_name: 'IRMASHID',
        role: 'superadmin',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
      {
        id: 2,
        username: 'petugas1',
        password_hash: 'h',
        full_name: 'Petugas',
        role: 'petugas',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
      {
        id: 3,
        username: 'demo',
        password_hash: 'h',
        full_name: 'Demo',
        role: 'demo',
        token_version: 0,
        created_at: new Date().toISOString(),
      },
    ]);
    const env: Bindings = { DB: db, JWT_SECRET: TEST_JWT_SECRET, APP_ENV: 'development' };

    expect((await app.request('/api/audit-logs', {}, env)).status).toBe(401);

    const petugasCookie = await signTestSessionCookie({
      id: 2,
      username: 'petugas1',
      fullName: 'Petugas',
      role: 'petugas',
      tv: 0,
    });
    expect(
      (await app.request('/api/audit-logs', { headers: { Cookie: petugasCookie } }, env)).status
    ).toBe(403);

    const demoCookie = await signTestSessionCookie({
      id: 3,
      username: 'demo',
      fullName: 'Demo',
      role: 'demo',
      tv: 0,
    });
    expect(
      (await app.request('/api/audit-logs', { headers: { Cookie: demoCookie } }, env)).status
    ).toBe(403);

    const adminCookie = await signTestSessionCookie({
      id: 1,
      username: 'Irmashid',
      fullName: 'IRMASHID',
      role: 'superadmin',
      tv: 0,
    });
    const listRes = await app.request(
      '/api/audit-logs',
      { headers: { Cookie: adminCookie } },
      env
    );
    expect(listRes.status).toBe(200);
    expect(listRes.headers.get('Cache-Control')).toBe('no-store');

    // Tidak ada endpoint mutasi
    const delRes = await app.request(
      '/api/audit-logs/1',
      { method: 'DELETE', headers: { Cookie: adminCookie, Origin: 'http://localhost' } },
      env
    );
    expect(delRes.status).toBe(404);
  });
});
