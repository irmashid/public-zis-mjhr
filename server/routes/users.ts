import type { Context } from 'hono';
import { Hono } from 'hono';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { sessions, users } from '../../src/db/schema';
import { LIMITS, isProtectedUsername } from '../../shared/constants';
import {
  createUserSchema,
  positiveIntIdParamSchema,
  updateRoleSchema,
  updateUserSchema,
} from '../../shared/schemas';
import {
  buildAuditInsert,
  getAuditRequestMeta,
  pickUserAuditSnapshot,
  serializeAuditSnapshot,
  writeAuditLogSafe,
} from '../lib/audit';
import { checkPasswordStrength, hashPassword, verifyPassword } from '../lib/password';
import { issueSessionCookie } from '../lib/jwt';
import { zValidate } from '../lib/validate';
import {
  MAX_LOGIN_FAILURES,
  getRemainingLockMinutes,
  releaseAttemptKeys,
  reserveAttemptKeys,
} from '../lib/loginRateLimit';
import { authMiddleware, denyDemo, requireSuperadmin } from '../middleware/auth';
import { requireStepUp } from '../middleware/stepUp';
import type { AppEnv } from '../types';

export const userRoutes = new Hono<AppEnv>();

type PasswordCheckResult =
  | { ok: true }
  | { ok: false; status: 403 | 429; error: string };

/**
 * Memverifikasi password aktor dengan rate limit atomik D1 dan audit log
 * sebelum perubahan password dieksekusi.
 */
async function verifyActorPasswordWithRateLimit(
  c: Context<AppEnv>,
  targetUserId: number,
  candidatePassword: string,
  expectedPasswordHash: string,
  auditContext: 'protected_password_change' | 'password_change',
  invalidErrorMessage: string
): Promise<PasswordCheckResult> {
  const currentUser = c.get('user');
  const db = c.get('db');
  const verifyRateKey = `verify-password:${currentUser.id}`;
  const nowMs = Date.now();

  const reservation = await reserveAttemptKeys(
    c.env.DB,
    [{ key: verifyRateKey, maxFailures: MAX_LOGIN_FAILURES }],
    nowMs
  );
  if (reservation.blocked) {
    const remainingMinutes = getRemainingLockMinutes(reservation.lockedUntilMs, nowMs);
    // Tulis audit lock hanya pada transisi terkunci pertama agar request ulang tidak membanjiri D1.
    if (reservation.newlyLocked) {
      await writeAuditLogSafe(db, {
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'auth.step_up_failed',
        entityType: 'user',
        entityId: targetUserId,
        after: { locked: true, remainingMinutes, context: auditContext },
        ...getAuditRequestMeta(c),
      });
    }
    return {
      ok: false,
      status: 429,
      error: `Terlalu banyak percobaan konfirmasi password gagal. Silakan coba lagi dalam ${remainingMinutes} menit.`,
    };
  }

  const isValid = await verifyPassword(candidatePassword, expectedPasswordHash);
  if (!isValid) {
    await writeAuditLogSafe(db, {
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'auth.step_up_failed',
      entityType: 'user',
      entityId: targetUserId,
      after: {
        reason:
          auditContext === 'protected_password_change'
            ? 'invalid_current_password'
            : 'invalid_actor_password',
        context: auditContext,
      },
      ...getAuditRequestMeta(c),
    });
    // Kembalikan 403 (bukan 401) agar frontend tidak menganggap sesi login berakhir.
    return { ok: false, status: 403, error: invalidErrorMessage };
  }

  await releaseAttemptKeys(c.env.DB, [], [verifyRateKey], nowMs);
  return { ok: true };
}

userRoutes.use('*', authMiddleware, denyDemo);

userRoutes.get('/', requireSuperadmin, async (c) => {
  const db = c.get('db');
  const list = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.id));
  return c.json({ users: list });
});

userRoutes.post('/', requireSuperadmin, requireStepUp, zValidate('json', createUserSchema), async (c) => {
  const data = c.req.valid('json');
  const db = c.get('db');

  const normalizedUsername = data.username.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.username}) = ${normalizedUsername}`)
    .limit(1);

  if (existing) {
    return c.json({ error: 'Username sudah digunakan.' }, 409);
  }

  const strengthError = checkPasswordStrength(data.password, {
    username: data.username,
    fullName: data.fullName,
  });
  if (strengthError) {
    return c.json({ error: strengthError }, 400);
  }

  const passwordHash = await hashPassword(data.password);
  const currentUser = c.get('user');
  const meta = getAuditRequestMeta(c);
  const [createResults] = await db.batch([
    db
      .insert(users)
      .values({
        username: data.username,
        passwordHash,
        fullName: data.fullName,
        role: data.role,
      })
      .returning({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        createdAt: users.createdAt,
      }),
    buildAuditInsert(db, {
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'user.create',
      entityType: 'user',
      entityId: sql<string | null>`(SELECT CAST(id AS TEXT) FROM users WHERE lower(username) = ${normalizedUsername})`,
      before: null,
      after: {
        username: data.username,
        fullName: data.fullName,
        role: data.role,
      },
      ...meta,
    }),
  ]);

  const created = createResults[0];
  return c.json({ user: created }, 201);
});

userRoutes.put(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  zValidate('json', updateUserSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const data = c.req.valid('json');
    const currentUser = c.get('user');
    const db = c.get('db');

    const [targetUser] = await db
      .select({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        passwordHash: users.passwordHash,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!targetUser) return c.json({ error: 'Pengguna tidak ditemukan' }, 404);

    if (isProtectedUsername(targetUser.username)) {
      if (currentUser.id !== targetUser.id) {
        return c.json(
          { error: `Hanya pemilik akun ${targetUser.username} sendiri yang dapat mengganti password.` },
          403
        );
      }
      if (data.username !== targetUser.username) {
        return c.json(
          { error: `Username akun ${targetUser.username} dilindungi dan tidak dapat diubah.` },
          403
        );
      }
      if (!data.password || data.password.length < LIMITS.passwordMinLength) {
        return c.json(
          { error: `Password baru wajib diisi (minimal ${LIMITS.passwordMinLength} karakter).` },
          400
        );
      }
      const strengthError = checkPasswordStrength(data.password, {
        username: targetUser.username,
        fullName: targetUser.fullName,
      });
      if (strengthError) {
        return c.json({ error: strengthError }, 400);
      }
      if (!data.currentPassword) {
        return c.json(
          { error: `Password lama wajib diisi untuk mengganti password akun ${targetUser.username}.` },
          400
        );
      }
      const check = await verifyActorPasswordWithRateLimit(
        c,
        id,
        data.currentPassword,
        targetUser.passwordHash,
        'protected_password_change',
        'Password lama tidak sesuai.'
      );
      if (!check.ok) {
        return c.json({ error: check.error }, check.status);
      }

      const newHash = await hashPassword(data.password);
      const nextTokenVersion = targetUser.tokenVersion + 1;

      const nowIso = new Date().toISOString();
      const meta = getAuditRequestMeta(c);
      const [updateResults] = await db.batch([
        db
          .update(users)
          .set({
            passwordHash: newHash,
            tokenVersion: nextTokenVersion,
          })
          .where(eq(users.id, id))
          .returning({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            role: users.role,
            tokenVersion: users.tokenVersion,
            createdAt: users.createdAt,
          }),
        db
          .update(sessions)
          .set({ revokedAt: nowIso })
          .where(and(eq(sessions.userId, id), isNull(sessions.revokedAt))),
        buildAuditInsert(db, {
          actorId: currentUser.id,
          actorUsername: currentUser.username,
          actorRole: currentUser.role,
          action: 'user.update',
          entityType: 'user',
          entityId: id,
          before: pickUserAuditSnapshot(targetUser),
          after: {
            ...pickUserAuditSnapshot(targetUser),
            passwordChanged: true,
            sessionsRevoked: true,
          },
          createdAt: nowIso,
          ...meta,
        }),
      ]);
      const updated = updateResults[0];

      if (!updated) return c.json({ error: 'Pengguna tidak ditemukan' }, 404);

      // Terbitkan ulang cookie sesi untuk perangkat ini agar tidak ikut ter-logout.
      await issueSessionCookie(c, {
        id: updated.id,
        username: updated.username,
        fullName: updated.fullName,
        role: updated.role,
        tokenVersion: updated.tokenVersion,
      });

      return c.json({
        user: {
          id: updated.id,
          username: updated.username,
          fullName: updated.fullName,
          role: updated.role,
          createdAt: updated.createdAt,
        },
        sessionsRevoked: true,
      });
    }

    const normalizedUsername = data.username.trim().toLowerCase();
    const [duplicate] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(sql`lower(${users.username}) = ${normalizedUsername}`, sql`${users.id} != ${id}`))
      .limit(1);

    if (duplicate) {
      return c.json({ error: 'Username sudah digunakan oleh akun lain.' }, 409);
    }

    const isChangingPassword = Boolean(
      data.password && data.password.length >= LIMITS.passwordMinLength
    );
    const updateData: {
      username: string;
      fullName: string;
      passwordHash?: string;
      tokenVersion?: number;
    } = {
      username: data.username,
      fullName: data.fullName,
    };

    if (isChangingPassword && data.password) {
      const strengthError = checkPasswordStrength(data.password, {
        username: data.username,
        fullName: data.fullName,
      });
      if (strengthError) {
        return c.json({ error: strengthError }, 400);
      }
      if (!data.currentPassword) {
        return c.json(
          { error: 'Konfirmasi password Anda wajib diisi untuk mengganti password.' },
          400
        );
      }

      const actorPasswordHash =
        currentUser.id === targetUser.id
          ? targetUser.passwordHash
          : (
              await db
                .select({ passwordHash: users.passwordHash })
                .from(users)
                .where(eq(users.id, currentUser.id))
                .limit(1)
            )[0]?.passwordHash;

      if (!actorPasswordHash) {
        return c.json({ error: 'Konfirmasi password tidak sesuai.' }, 403);
      }

      const check = await verifyActorPasswordWithRateLimit(
        c,
        id,
        data.currentPassword,
        actorPasswordHash,
        'password_change',
        'Konfirmasi password tidak sesuai.'
      );
      if (!check.ok) {
        return c.json({ error: check.error }, check.status);
      }

      updateData.passwordHash = await hashPassword(data.password);
      updateData.tokenVersion = targetUser.tokenVersion + 1;
    }

    let updated;
    const meta = getAuditRequestMeta(c);
    const nowIso = new Date().toISOString();
    const auditEntry = {
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      actorRole: currentUser.role,
      action: 'user.update',
      entityType: 'user',
      entityId: id,
      before: pickUserAuditSnapshot(targetUser),
      after: {
        id: targetUser.id,
        username: data.username,
        fullName: data.fullName,
        role: targetUser.role,
        passwordChanged: isChangingPassword,
      },
      createdAt: nowIso,
      ...meta,
    };
    if (isChangingPassword) {
      const [updateResults] = await db.batch([
        db
          .update(users)
          .set(updateData)
          .where(eq(users.id, id))
          .returning({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            role: users.role,
            tokenVersion: users.tokenVersion,
            createdAt: users.createdAt,
          }),
        db
          .update(sessions)
          .set({ revokedAt: nowIso })
          .where(and(eq(sessions.userId, id), isNull(sessions.revokedAt))),
        buildAuditInsert(db, auditEntry),
      ]);
      updated = updateResults[0];
    } else {
      const [updateResults] = await db.batch([
        db
          .update(users)
          .set(updateData)
          .where(eq(users.id, id))
          .returning({
            id: users.id,
            username: users.username,
            fullName: users.fullName,
            role: users.role,
            tokenVersion: users.tokenVersion,
            createdAt: users.createdAt,
          }),
        buildAuditInsert(db, auditEntry),
      ]);
      updated = updateResults[0];
    }

    if (!updated) return c.json({ error: 'Pengguna tidak ditemukan' }, 404);

    if (isChangingPassword && currentUser.id === updated.id) {
      await issueSessionCookie(c, {
        id: updated.id,
        username: updated.username,
        fullName: updated.fullName,
        role: updated.role,
        tokenVersion: updated.tokenVersion,
      });
    }

    return c.json({
      user: {
        id: updated.id,
        username: updated.username,
        fullName: updated.fullName,
        role: updated.role,
        createdAt: updated.createdAt,
      },
      sessionsRevoked: isChangingPassword,
    });
  }
);

userRoutes.patch(
  '/:id/role',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  zValidate('json', updateRoleSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const data = c.req.valid('json');
    const currentUser = c.get('user');
    if (id === currentUser.id) {
      return c.json({ error: 'Tidak dapat mengubah role akun sendiri yang sedang aktif.' }, 400);
    }

    const db = c.get('db');
    const [targetUser] = await db
      .select({ id: users.id, username: users.username, role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!targetUser) return c.json({ error: 'Pengguna tidak ditemukan' }, 404);
    if (isProtectedUsername(targetUser.username)) {
      return c.json(
        { error: `Role akun ${targetUser.username} dilindungi dan tidak dapat diubah.` },
        403
      );
    }

    const meta = getAuditRequestMeta(c);
    const nowIso = new Date().toISOString();
    const beforeJson = serializeAuditSnapshot({
      id: targetUser.id,
      username: targetUser.username,
      role: targetUser.role,
    });
    const afterJson = serializeAuditSnapshot({
      id: targetUser.id,
      username: targetUser.username,
      role: data.role,
    });

    // Proteksi TOCTOU atomik: cek jumlah superadmin langsung di dalam UPDATE,
    // naikkan token_version, tulis audit_logs, dan revokasi seluruh sesi aktif target
    // hanya bila UPDATE benar-benar mengubah baris (changes() > 0).
    const [updateResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE users
         SET role = ?1, token_version = token_version + 1
         WHERE id = ?2
           AND (role != 'superadmin' OR ?1 = 'superadmin' OR (SELECT COUNT(*) FROM users WHERE role = 'superadmin') > 1)
         RETURNING id, username, full_name AS fullName, role, created_at AS createdAt`
      ).bind(data.role, id),
      c.env.DB.prepare(
        `INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, entity_type, entity_id, before_json, after_json, ip, user_agent, created_at)
         SELECT ?1, ?2, ?3, 'user.role_change', 'user', CAST(?4 AS TEXT), ?5, ?6, ?7, ?8, ?9
         WHERE changes() > 0`
      ).bind(
        currentUser.id,
        currentUser.username.slice(0, 100),
        currentUser.role.slice(0, 32),
        id,
        beforeJson,
        afterJson,
        meta.ip,
        meta.userAgent,
        nowIso
      ),
      c.env.DB.prepare(
        `UPDATE sessions
         SET revoked_at = ?1
         WHERE user_id = ?2
           AND revoked_at IS NULL
           AND changes() > 0`
      ).bind(nowIso, id),
    ]);

    const updated = (updateResult.results?.[0] ?? null) as {
      id: number;
      username: string;
      fullName: string;
      role: 'superadmin' | 'petugas' | 'demo';
      createdAt: string;
    } | null;

    if (!updated) {
      const [stillExists] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      if (stillExists && stillExists.role === 'superadmin' && data.role !== 'superadmin') {
        return c.json(
          { error: 'Tidak dapat menurunkan role. Minimal harus tersisa satu Superadmin.' },
          400
        );
      }
      return c.json({ error: 'Pengguna tidak ditemukan' }, 404);
    }
    return c.json({ user: updated });
  }
);

userRoutes.delete(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const currentUser = c.get('user');
    if (id === currentUser.id) {
      return c.json({ error: 'Tidak dapat menghapus akun yang sedang aktif.' }, 400);
    }

    const db = c.get('db');
    const [targetUser] = await db
      .select({ id: users.id, username: users.username, role: users.role })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!targetUser) return c.json({ error: 'Pengguna tidak ditemukan' }, 404);
    if (isProtectedUsername(targetUser.username)) {
      return c.json(
        { error: `Akun ${targetUser.username} dilindungi dan tidak dapat dihapus.` },
        403
      );
    }

    const meta = getAuditRequestMeta(c);
    const nowIso = new Date().toISOString();
    const beforeJson = serializeAuditSnapshot({
      id: targetUser.id,
      username: targetUser.username,
      role: targetUser.role,
    });

    // Proteksi TOCTOU atomik: cek jumlah superadmin langsung di dalam DELETE,
    // dan hanya tulis audit_logs bila DELETE benar-benar menghapus baris (changes() > 0).
    const [deleteResult] = await c.env.DB.batch([
      c.env.DB.prepare(
        `DELETE FROM users
         WHERE id = ?1
           AND (role != 'superadmin' OR (SELECT COUNT(*) FROM users WHERE role = 'superadmin') > 1)
         RETURNING id`
      ).bind(id),
      c.env.DB.prepare(
        `INSERT INTO audit_logs (actor_id, actor_username, actor_role, action, entity_type, entity_id, before_json, after_json, ip, user_agent, created_at)
         SELECT ?1, ?2, ?3, 'user.delete', 'user', CAST(?4 AS TEXT), ?5, NULL, ?6, ?7, ?8
         WHERE changes() > 0`
      ).bind(
        currentUser.id,
        currentUser.username.slice(0, 100),
        currentUser.role.slice(0, 32),
        id,
        beforeJson,
        meta.ip,
        meta.userAgent,
        nowIso
      ),
    ]);

    const deleted = (deleteResult.results?.[0] ?? null) as { id: number } | null;
    if (!deleted) {
      const [stillExists] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      if (stillExists && stillExists.role === 'superadmin') {
        return c.json({ error: 'Tidak dapat menghapus Superadmin terakhir.' }, 400);
      }
      return c.json({ error: 'Pengguna tidak ditemukan' }, 404);
    }

    return c.json({ success: true });
  }
);
