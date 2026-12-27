import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import { verify } from 'hono/jwt';
import { eq } from 'drizzle-orm';
import { sessions, users } from '../../src/db/schema';
import { getSessionCookieName } from '../lib/env';
import {
  SESSION_IDLE_TIMEOUT_SECONDS,
  SESSION_TOUCH_THROTTLE_MS,
  clearSessionCookie,
  getJwtSecret,
  revokeSessionById,
} from '../lib/jwt';
import type { AppEnv, JwtPayload } from '../types';

export const authMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  const cookieName = getSessionCookieName(c.env);
  const token = getCookie(c, cookieName);
  if (!token) {
    return c.json({ error: 'Sesi tidak ditemukan. Silakan login kembali.' }, 401);
  }

  // Ambil secret di luar try/catch verifikasi JWT agar error konfigurasi tetap menjadi 500.
  const secret = getJwtSecret(c.env);

  let payload: JwtPayload;
  try {
    payload = (await verify(token, secret, 'HS256')) as JwtPayload;
  } catch {
    clearSessionCookie(c);
    return c.json({ error: 'Sesi tidak valid atau telah berakhir.' }, 401);
  }

  if (!payload.sid || typeof payload.sid !== 'string' || payload.sid.trim().length === 0) {
    clearSessionCookie(c);
    return c.json({ error: 'Sesi tidak valid. Silakan login kembali.' }, 401);
  }

  const db = c.get('db');
  const [sessionRow] = await db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
      revokedAt: sessions.revokedAt,
    })
    .from(sessions)
    .where(eq(sessions.id, payload.sid))
    .limit(1);

  if (!sessionRow || sessionRow.userId !== payload.id || sessionRow.revokedAt !== null) {
    clearSessionCookie(c);
    return c.json({ error: 'Sesi tidak valid atau telah berakhir. Silakan login kembali.' }, 401);
  }

  const nowMs = Date.now();
  const expiresMs = Date.parse(sessionRow.expiresAt);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    clearSessionCookie(c);
    return c.json({ error: 'Sesi telah berakhir. Silakan login kembali.' }, 401);
  }

  const lastSeenMs = Date.parse(sessionRow.lastSeenAt);
  if (
    !Number.isFinite(lastSeenMs) ||
    nowMs - lastSeenMs > SESSION_IDLE_TIMEOUT_SECONDS * 1000
  ) {
    try {
      await revokeSessionById(db, sessionRow.id, sessionRow.userId, new Date(nowMs).toISOString());
    } catch {
      // Best-effort revocation; respons tetap 401.
    }
    clearSessionCookie(c);
    return c.json(
      { error: 'Sesi berakhir otomatis karena tidak ada aktivitas. Silakan login kembali.' },
      401
    );
  }

  const [dbUser] = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      role: users.role,
      tokenVersion: users.tokenVersion,
    })
    .from(users)
    .where(eq(users.id, payload.id))
    .limit(1);

  if (!dbUser) {
    clearSessionCookie(c);
    return c.json({ error: 'Sesi tidak valid atau pengguna sudah tidak aktif.' }, 401);
  }

  if ((payload.tv ?? 0) !== dbUser.tokenVersion) {
    clearSessionCookie(c);
    return c.json(
      { error: 'Sesi telah berakhir karena perubahan keamanan akun. Silakan login kembali.' },
      401
    );
  }

  // Perbarui last_seen_at secara throttled (maksimal 1x per 60 detik per sesi).
  if (nowMs - lastSeenMs > SESSION_TOUCH_THROTTLE_MS) {
    try {
      await db
        .update(sessions)
        .set({ lastSeenAt: new Date(nowMs).toISOString() })
        .where(eq(sessions.id, sessionRow.id));
    } catch {
      // Gagal update aktivitas tidak menggagalkan request sah.
    }
  }

  c.set('user', {
    id: dbUser.id,
    username: dbUser.username,
    fullName: dbUser.fullName,
    role: dbUser.role,
    tv: dbUser.tokenVersion,
    sid: sessionRow.id,
    exp: payload.exp,
  });
  await next();
});

export const requireSuperadmin = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get('user');
  if (!user || user.role !== 'superadmin') {
    return c.json({ error: 'Akses ditolak. Hanya Superadmin yang berwenang.' }, 403);
  }
  await next();
});

export const denyDemo = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get('user');
  if (user?.role === 'demo') {
    return c.json(
      { error: 'Akses ditolak. Akun demo hanya menggunakan data simulasi terpisah.' },
      403
    );
  }
  await next();
});
