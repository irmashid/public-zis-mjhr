import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { verify } from 'hono/jwt';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { users } from '../../src/db/schema';
import { loginSchema } from '../../shared/schemas';
import { zValidate } from '../lib/validate';
import { getSessionCookieName, isProduction } from '../lib/env';
import {
  clearSessionCookie,
  getJwtSecret,
  issueSessionCookie,
  revokeSessionById,
} from '../lib/jwt';
import { getAuditRequestMeta, writeAuditLogSafe } from '../lib/audit';
import { DUMMY_PASSWORD_HASH, verifyPassword } from '../lib/password';
import { STEP_UP_TTL_SECONDS, signStepUpToken } from '../lib/stepUp';
import {
  MAX_IP_LOGIN_FAILURES,
  MAX_LOGIN_FAILURES,
  MAX_USERNAME_LOGIN_FAILURES,
  buildLoginAttemptKeys,
  cleanupStaleLoginAttempts,
  getRemainingLockMinutes,
  normalizeClientIp,
  releaseAttemptKeys,
  reserveAttemptKeys,
} from '../lib/loginRateLimit';
import { authMiddleware, denyDemo } from '../middleware/auth';
import type { AppEnv, JwtPayload } from '../types';

const stepUpBodySchema = z.object({
  password: z.string().min(1, 'Password wajib diisi.').max(200),
});

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/login', zValidate('json', loginSchema), async (c) => {
  const { username, password } = c.req.valid('json');
  getJwtSecret(c.env);
  const db = c.get('db');
  const isProd = isProduction(c.env);

  // Jangan pernah mempercayai X-Forwarded-For dari klien; hanya CF-Connecting-IP.
  const ip = normalizeClientIp(c.req.header('CF-Connecting-IP'), isProd);
  if (!ip) {
    return c.json(
      { error: 'Permintaan tidak dapat diproses. Alamat klien tidak valid.' },
      400
    );
  }

  const nowMs = Date.now();
  const { usernameKey, userIpKey, ipKey, globalUserKey } = buildLoginAttemptKeys(ip, username);

  // Reservasi ketiga key secara atomik SEBELUM query user dan PBKDF2
  // agar gelombang request paralel tidak bisa melewati batas percobaan atau membebani CPU.
  // Catatan: batas global per username membantu menahan serangan terdistribusi lintas IP,
  // sementara aturan rate limiting Cloudflare WAF/Turnstile tetap direkomendasikan di edge.
  const reservation = await reserveAttemptKeys(
    c.env.DB,
    [
      { key: userIpKey, maxFailures: MAX_LOGIN_FAILURES },
      { key: ipKey, maxFailures: MAX_IP_LOGIN_FAILURES },
      { key: globalUserKey, maxFailures: MAX_USERNAME_LOGIN_FAILURES },
    ],
    nowMs
  );

  if (reservation.blocked) {
    const remainingMinutes = getRemainingLockMinutes(reservation.lockedUntilMs, nowMs);
    // Hindari cleanupStaleLoginAttempts dan deduplikasi audit auth.login_locked per transisi lock
    // agar banjir request saat terkunci tidak mengamplifikasi write D1.
    if (reservation.newlyLocked) {
      await writeAuditLogSafe(db, {
        actorId: null,
        actorUsername: usernameKey || 'unknown',
        actorRole: 'anonymous',
        action: 'auth.login_locked',
        entityType: 'auth',
        entityId: usernameKey || null,
        after: { locked: true, remainingMinutes },
        ...getAuditRequestMeta(c),
      });
    }
    return c.json(
      {
        error: `Terlalu banyak percobaan login gagal. Silakan coba lagi dalam ${remainingMinutes} menit.`,
      },
      429
    );
  }

  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.username}) = ${usernameKey}`)
    .limit(1);

  const passwordValid = await verifyPassword(
    password,
    user ? user.passwordHash : DUMMY_PASSWORD_HASH
  );

  if (!user || !passwordValid) {
    await cleanupStaleLoginAttempts(c.env.DB, nowMs);
    await writeAuditLogSafe(db, {
      actorId: null,
      actorUsername: usernameKey || 'unknown',
      actorRole: 'anonymous',
      action: 'auth.login_failed',
      entityType: 'auth',
      entityId: user ? user.id : null,
      after: { reason: 'invalid_credentials' },
      ...getAuditRequestMeta(c),
    });
    return c.json({ error: 'Username atau password salah.' }, 401);
  }

  // Login berhasil: hapus catatan gagal (IP + username) dan kurangi reservasi IP & global username
  // agar login sah tidak dihitung sebagai kegagalan tanpa mereset kegagalan bersih milik IP lain.
  await releaseAttemptKeys(
    c.env.DB,
    [
      { key: ipKey, maxFailures: MAX_IP_LOGIN_FAILURES },
      { key: globalUserKey, maxFailures: MAX_USERNAME_LOGIN_FAILURES },
    ],
    [userIpKey],
    nowMs
  );

  await issueSessionCookie(c, {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  await writeAuditLogSafe(db, {
    actorId: user.id,
    actorUsername: user.username,
    actorRole: user.role,
    action: 'auth.login_success',
    entityType: 'auth',
    entityId: user.id,
    ...getAuditRequestMeta(c),
  });

  return c.json({
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
    },
  });
});

authRoutes.post('/logout', async (c) => {
  const cookieName = getSessionCookieName(c.env);
  const token = getCookie(c, cookieName);
  if (token) {
    try {
      const secret = getJwtSecret(c.env);
      const payload = (await verify(token, secret, 'HS256')) as JwtPayload;
      if (payload?.sid && typeof payload.sid === 'string' && typeof payload.id === 'number') {
        const db = c.get('db');
        await revokeSessionById(db, payload.sid, payload.id);
        await writeAuditLogSafe(db, {
          actorId: payload.id,
          actorUsername: payload.username,
          actorRole: payload.role,
          action: 'auth.logout',
          entityType: 'auth',
          entityId: payload.id,
          ...getAuditRequestMeta(c),
        });
      }
    } catch {
      // Logout tetap sukses dan membersihkan cookie meskipun token kedaluwarsa/tidak valid.
    }
  }

  clearSessionCookie(c);
  // Bersihkan cache HTTP browser pada logout tanpa menghapus cookie aplikasi lain di domain sama.
  c.header('Clear-Site-Data', '"cache"');
  return c.json({ success: true });
});

authRoutes.post(
  '/step-up',
  authMiddleware,
  denyDemo,
  zValidate('json', stepUpBodySchema),
  async (c) => {
    const { password } = c.req.valid('json');
    const currentUser = c.get('user');
    const db = c.get('db');
    const nowMs = Date.now();
    const rateKey = `stepup:${currentUser.id}`;

    const reservation = await reserveAttemptKeys(
      c.env.DB,
      [{ key: rateKey, maxFailures: MAX_LOGIN_FAILURES }],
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
          entityType: 'auth',
          entityId: currentUser.id,
          after: { locked: true, remainingMinutes },
          ...getAuditRequestMeta(c),
        });
      }
      return c.json(
        {
          error: `Terlalu banyak percobaan konfirmasi gagal. Silakan coba lagi dalam ${remainingMinutes} menit.`,
        },
        429
      );
    }

    const [dbUser] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(sql`${users.id} = ${currentUser.id}`)
      .limit(1);

    const passwordValid = await verifyPassword(
      password,
      dbUser ? dbUser.passwordHash : DUMMY_PASSWORD_HASH
    );

    if (!dbUser || !passwordValid) {
      await writeAuditLogSafe(db, {
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'auth.step_up_failed',
        entityType: 'auth',
        entityId: currentUser.id,
        after: { reason: 'invalid_password' },
        ...getAuditRequestMeta(c),
      });
      return c.json({ error: 'Password tidak sesuai.' }, 403);
    }

    await releaseAttemptKeys(c.env.DB, [], [rateKey], nowMs);
    const stepUpToken = await signStepUpToken(c.env, currentUser);
    return c.json({
      stepUpToken,
      expiresIn: STEP_UP_TTL_SECONDS,
    });
  }
);

authRoutes.get('/me', authMiddleware, async (c) => {
  const user = c.get('user');
  return c.json({
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
    },
  });
});
