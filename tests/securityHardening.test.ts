import { describe, expect, it } from 'vitest';
import { app } from '../server/app';
import type { Bindings } from '../server/types';
import {
  TEST_JWT_SECRET,
  createActiveSessionRow,
  signTestSessionCookie,
  signTestStepUpToken,
} from './helpers/auth';
import { createSqliteTestD1 } from './helpers/sqliteD1';

function seedUserAndSession(
  sqlite: ReturnType<typeof createSqliteTestD1>['sqlite'],
  user: { id: number; username: string; fullName: string; role: 'superadmin' | 'petugas' | 'demo' }
) {
  sqlite
    .prepare(
      `INSERT INTO users (id, username, password_hash, full_name, role, token_version)
       VALUES (?, ?, 'hash', ?, ?, 0)`
    )
    .run(user.id, user.username, user.fullName, user.role);
  const s = createActiveSessionRow(user.id);
  sqlite
    .prepare(
      `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, NULL)`
    )
    .run(s.id, s.user_id, s.created_at, s.last_seen_at, s.expires_at);
}

describe('Hardening integrasi SQLite nyata', () => {
  it('kegagalan penulisan audit ikut me-rollback settings.create dan user.create', async () => {
    const { sqlite, db } = createSqliteTestD1();
    try {
      seedUserAndSession(sqlite, {
        id: 1,
        username: 'admin1',
        fullName: 'Admin Satu',
        role: 'superadmin',
      });
      // Pasang trigger gagal sementara untuk mensimulasikan kegagalan tulis audit_logs
      sqlite.exec(`
        CREATE TRIGGER fail_audit_insert
        BEFORE INSERT ON audit_logs
        BEGIN
          SELECT RAISE(ABORT, 'simulated audit failure');
        END;
      `);

      const env: Bindings = {
        DB: db,
        JWT_SECRET: TEST_JWT_SECRET,
        APP_ENV: 'development',
      };
      const cookie = await signTestSessionCookie({
        id: 1,
        username: 'admin1',
        fullName: 'Admin Satu',
        role: 'superadmin',
        tv: 0,
      });
      const stepUp = await signTestStepUpToken({ id: 1, tv: 0 });

      const settingsRes = await app.request(
        '/api/settings',
        {
          method: 'PUT',
          headers: {
            Cookie: cookie,
            'X-Step-Up-Token': stepUp,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ hijriYear: '1448 H', moneyPerMuzakki: 50000, ricePerMuzakki: 3.5 }),
        },
        env
      );
      expect(settingsRes.status).toBe(500);
      expect(
        (sqlite.prepare('SELECT COUNT(*) AS c FROM zakat_settings').get() as { c: number }).c
      ).toBe(0);

      const userRes = await app.request(
        '/api/users',
        {
          method: 'POST',
          headers: {
            Cookie: cookie,
            'X-Step-Up-Token': stepUp,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: 'petugas_rollback',
            fullName: 'Petugas Rollback',
            password: 'PasswordAman#2026',
            role: 'petugas',
          }),
        },
        env
      );
      expect(userRes.status).toBe(500);
      expect(
        (
          sqlite
            .prepare("SELECT COUNT(*) AS c FROM users WHERE username = 'petugas_rollback'")
            .get() as { c: number }
        ).c
      ).toBe(0);
    } finally {
      sqlite.close();
    }
  });

  it('mencegah TOCTOU penurunan/penghapusan dua superadmin terakhir secara paralel tanpa audit palsu', async () => {
    const { sqlite, db } = createSqliteTestD1();
    try {
      seedUserAndSession(sqlite, {
        id: 1,
        username: 'admin1',
        fullName: 'Admin Satu',
        role: 'superadmin',
      });
      seedUserAndSession(sqlite, {
        id: 2,
        username: 'admin2',
        fullName: 'Admin Dua',
        role: 'superadmin',
      });

      const env: Bindings = {
        DB: db,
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
      const stepUp1 = await signTestStepUpToken({ id: 1, tv: 0 });
      const stepUp2 = await signTestStepUpToken({ id: 2, tv: 0 });

      // Admin 1 menurunkan Admin 2 dan Admin 2 menurunkan Admin 1 secara bersamaan
      const [res1, res2] = await Promise.all([
        app.request(
          '/api/users/2/role',
          {
            method: 'PATCH',
            headers: {
              Cookie: cookie1,
              'X-Step-Up-Token': stepUp1,
              Origin: 'http://localhost',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ role: 'petugas' }),
          },
          env
        ),
        app.request(
          '/api/users/1/role',
          {
            method: 'PATCH',
            headers: {
              Cookie: cookie2,
              'X-Step-Up-Token': stepUp2,
              Origin: 'http://localhost',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ role: 'petugas' }),
          },
          env
        ),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 400]);

      const superadminCount = (
        sqlite.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'superadmin'").get() as {
          c: number;
        }
      ).c;
      expect(superadminCount).toBe(1);

      // Hanya satu audit user.role_change yang boleh tertulis (bukan dua)
      const auditCount = (
        sqlite
          .prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'user.role_change'")
          .get() as { c: number }
      ).c;
      expect(auditCount).toBe(1);

      // Coba hapus satu-satunya superadmin tersisa oleh akun itu tidak mungkin,
      // maka uji pula skenario paralel DELETE pada 2 superadmin baru:
      sqlite
        .prepare(
          `INSERT INTO users (id, username, password_hash, full_name, role, token_version)
           VALUES (3, 'admin3', 'hash', 'Admin Tiga', 'superadmin', 0)`
        )
        .run();
      const s3 = createActiveSessionRow(3);
      sqlite
        .prepare(
          `INSERT INTO sessions (id, user_id, created_at, last_seen_at, expires_at, revoked_at)
           VALUES (?, ?, ?, ?, ?, NULL)`
        )
        .run(s3.id, s3.user_id, s3.created_at, s3.last_seen_at, s3.expires_at);
      const cookie3 = await signTestSessionCookie({
        id: 3,
        username: 'admin3',
        fullName: 'Admin Tiga',
        role: 'superadmin',
        tv: 0,
      });
      const stepUp3 = await signTestStepUpToken({ id: 3, tv: 0 });
      const activeSuperId = (
        sqlite.prepare("SELECT id FROM users WHERE role = 'superadmin' AND id != 3").get() as {
          id: number;
        }
      ).id;
      const activeCookie = activeSuperId === 1 ? cookie1 : cookie2;
      const activeStepUp = activeSuperId === 1 ? stepUp1 : stepUp2;

      const [delA, delB] = await Promise.all([
        app.request(
          `/api/users/${activeSuperId}`,
          {
            method: 'DELETE',
            headers: {
              Cookie: cookie3,
              'X-Step-Up-Token': stepUp3,
              Origin: 'http://localhost',
            },
          },
          env
        ),
        app.request(
          '/api/users/3',
          {
            method: 'DELETE',
            headers: {
              Cookie: activeCookie,
              'X-Step-Up-Token': activeStepUp,
              Origin: 'http://localhost',
            },
          },
          env
        ),
      ]);
      expect([delA.status, delB.status].sort()).toEqual([200, 400]);
      expect(
        (
          sqlite.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'superadmin'").get() as {
            c: number;
          }
        ).c
      ).toBe(1);
      expect(
        (
          sqlite
            .prepare("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'user.delete'")
            .get() as { c: number }
        ).c
      ).toBe(1);
    } finally {
      sqlite.close();
    }
  });

  it('bentrok idempotency_key paralel dan kegagalan insert tidak meninggalkan gap receipt_counters', async () => {
    const { sqlite, db } = createSqliteTestD1();
    try {
      seedUserAndSession(sqlite, {
        id: 1,
        username: 'petugas1',
        fullName: 'Petugas Satu',
        role: 'petugas',
      });
      sqlite
        .prepare(
          `INSERT INTO zakat_settings (hijri_year, money_per_muzakki, rice_per_muzakki)
           VALUES ('1448 H', 50000, 3.5)`
        )
        .run();

      const env: Bindings = {
        DB: db,
        JWT_SECRET: TEST_JWT_SECRET,
        APP_ENV: 'development',
      };
      const cookie = await signTestSessionCookie({
        id: 1,
        username: 'petugas1',
        fullName: 'Petugas Satu',
        role: 'petugas',
        tv: 0,
      });

      const key = 'aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb';
      const payload = JSON.stringify({
        zakatType: 'uang',
        muzakkiNames: ['AHMAD'],
        amountPaid: 50000,
        idempotencyKey: key,
      });

      const [r1, r2] = await Promise.all([
        app.request(
          '/api/transactions',
          {
            method: 'POST',
            headers: {
              Cookie: cookie,
              Origin: 'http://localhost',
              'Content-Type': 'application/json',
            },
            body: payload,
          },
          env
        ),
        app.request(
          '/api/transactions',
          {
            method: 'POST',
            headers: {
              Cookie: cookie,
              Origin: 'http://localhost',
              'Content-Type': 'application/json',
            },
            body: payload,
          },
          env
        ),
      ]);

      expect([r1.status, r2.status].sort()).toEqual([200, 201]);
      expect(
        (sqlite.prepare('SELECT last_seq FROM receipt_counters WHERE prefix = ?').get('ZKT-1448-') as {
          last_seq: number;
        }).last_seq
      ).toBe(1);

      // Simulasikan kegagalan insert muzakki -> counter tidak boleh naik
      sqlite.exec(`
        CREATE TRIGGER fail_muzakki_insert
        BEFORE INSERT ON transaction_muzakkis
        BEGIN
          SELECT RAISE(ABORT, 'simulated muzakki failure');
        END;
      `);

      const failRes = await app.request(
        '/api/transactions',
        {
          method: 'POST',
          headers: {
            Cookie: cookie,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            zakatType: 'uang',
            muzakkiNames: ['BUDI'],
            amountPaid: 50000,
          }),
        },
        env
      );
      expect(failRes.status).toBe(500);
      expect(
        (sqlite.prepare('SELECT last_seq FROM receipt_counters WHERE prefix = ?').get('ZKT-1448-') as {
          last_seq: number;
        }).last_seq
      ).toBe(1);

      // Setelah trigger dihapus, transaksi berikutnya mendapat nomor ZKT-1448-0002 (rapat tanpa gap!)
      sqlite.exec('DROP TRIGGER fail_muzakki_insert;');
      const okRes = await app.request(
        '/api/transactions',
        {
          method: 'POST',
          headers: {
            Cookie: cookie,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            zakatType: 'uang',
            muzakkiNames: ['CITRA'],
            amountPaid: 50000,
          }),
        },
        env
      );
      expect(okRes.status).toBe(201);
      const okBody = (await okRes.json()) as { transaction: { receiptNumber: string } };
      expect(okBody.transaction.receiptNumber).toBe('ZKT-1448-0002');
      expect(
        (sqlite.prepare('SELECT last_seq FROM receipt_counters WHERE prefix = ?').get('ZKT-1448-') as {
          last_seq: number;
        }).last_seq
      ).toBe(2);
    } finally {
      sqlite.close();
    }
  });

  it('trigger append-only menolak UPDATE/DELETE audit_logs tetapi mengizinkan FK actor_id ON DELETE SET NULL', () => {
    const { sqlite } = createSqliteTestD1();
    try {
      seedUserAndSession(sqlite, {
        id: 10,
        username: 'petugas_audit',
        fullName: 'Petugas Audit',
        role: 'petugas',
      });
      sqlite
        .prepare(
          `INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, entity_type, entity_id)
           VALUES (10, 'petugas_audit', 'petugas', 'auth.login_success', 'auth', '10')`
        )
        .run();

      // (a) UPDATE kolom lain ditolak
      expect(() =>
        sqlite.prepare("UPDATE audit_logs SET action = 'tampered' WHERE id = 1").run()
      ).toThrow(/audit_logs is append-only/);

      // UPDATE actor_id ke NULL bersamaan dengan kolom lain tetap ditolak
      expect(() =>
        sqlite
          .prepare("UPDATE audit_logs SET actor_id = NULL, actor_username = 'x' WHERE id = 1")
          .run()
      ).toThrow(/audit_logs is append-only/);

      // (b) DELETE ditolak
      expect(() => sqlite.prepare('DELETE FROM audit_logs WHERE id = 1').run()).toThrow(
        /audit_logs is append-only/
      );

      // (c) Hapus user yang punya catatan audit_logs tetap berhasil & actor_id menjadi NULL
      sqlite.prepare('DELETE FROM users WHERE id = 10').run();
      const row = sqlite
        .prepare('SELECT actor_id, actor_username, action FROM audit_logs WHERE id = 1')
        .get() as { actor_id: number | null; actor_username: string; action: string };
      expect(row.actor_id).toBeNull();
      expect(row.actor_username).toBe('petugas_audit');
      expect(row.action).toBe('auth.login_success');
    } finally {
      sqlite.close();
    }
  });

  it('PATCH /api/users/:id/role menaikkan token_version, merevokasi sesi aktif target, dan menolak sesi lama (401)', async () => {
    const { sqlite, db } = createSqliteTestD1();
    try {
      seedUserAndSession(sqlite, {
        id: 1,
        username: 'admin1',
        fullName: 'Admin Satu',
        role: 'superadmin',
      });
      seedUserAndSession(sqlite, {
        id: 2,
        username: 'admin2',
        fullName: 'Admin Dua',
        role: 'superadmin',
      });

      const env: Bindings = {
        DB: db,
        JWT_SECRET: TEST_JWT_SECRET,
        APP_ENV: 'development',
      };

      const cookieAdmin1 = await signTestSessionCookie({
        id: 1,
        username: 'admin1',
        fullName: 'Admin Satu',
        role: 'superadmin',
        tv: 0,
      });
      const stepUpAdmin1 = await signTestStepUpToken({ id: 1, tv: 0 });

      const cookieAdmin2 = await signTestSessionCookie({
        id: 2,
        username: 'admin2',
        fullName: 'Admin Dua',
        role: 'superadmin',
        tv: 0,
      });

      // Pastikan sesi admin2 aktif sebelum perubahan role
      const beforeMe = await app.request(
        '/api/auth/me',
        { headers: { Cookie: cookieAdmin2 } },
        env
      );
      expect(beforeMe.status).toBe(200);

      // Admin1 menurunkan role Admin2 ke petugas
      const patchRes = await app.request(
        '/api/users/2/role',
        {
          method: 'PATCH',
          headers: {
            Cookie: cookieAdmin1,
            'X-Step-Up-Token': stepUpAdmin1,
            Origin: 'http://localhost',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ role: 'petugas' }),
        },
        env
      );
      expect(patchRes.status).toBe(200);

      // Verifikasi token_version bertambah dan seluruh sesi aktif admin2 ter-revokasi
      const targetRow = sqlite
        .prepare('SELECT role, token_version FROM users WHERE id = 2')
        .get() as { role: string; token_version: number };
      expect(targetRow.role).toBe('petugas');
      expect(targetRow.token_version).toBe(1);

      const activeSessions = sqlite
        .prepare('SELECT COUNT(*) AS c FROM sessions WHERE user_id = 2 AND revoked_at IS NULL')
        .get() as { c: number };
      expect(activeSessions.c).toBe(0);

      // Sesi lama milik admin2 harus langsung ditolak 401
      const afterMe = await app.request(
        '/api/auth/me',
        { headers: { Cookie: cookieAdmin2 } },
        env
      );
      expect(afterMe.status).toBe(401);

      // Sesi milik admin1 (aktor) tetap valid
      const actorMe = await app.request(
        '/api/auth/me',
        { headers: { Cookie: cookieAdmin1 } },
        env
      );
      expect(actorMe.status).toBe(200);
    } finally {
      sqlite.close();
    }
  });
});
