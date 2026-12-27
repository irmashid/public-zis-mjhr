import type { Context } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { sign } from 'hono/jwt';
import { and, eq, isNull } from 'drizzle-orm';
import { sessions } from '../../src/db/schema';
import {
  getSessionCookieName,
  getSessionCookieOptions,
} from './env';
import type { AppEnv, Bindings, JwtPayload } from '../types';
import type { UserRole } from '../../shared/schemas';

export const MIN_JWT_SECRET_LENGTH = 32;
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;
export const SESSION_IDLE_TIMEOUT_SECONDS = 60 * 10;
export const SESSION_TOUCH_THROTTLE_MS = 60 * 1000;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function getJwtSecret(env: Bindings): string {
  const secret = env?.JWT_SECRET;
  if (!secret || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new ConfigError(
      `Konfigurasi JWT_SECRET tidak valid (kosong atau kurang dari ${MIN_JWT_SECRET_LENGTH} karakter).`
    );
  }
  return secret;
}

export function clearSessionCookie(c: Context<AppEnv>): void {
  const cookieName = getSessionCookieName(c.env);
  deleteCookie(c, cookieName, getSessionCookieOptions(c.env));
}

export async function issueSessionCookie(
  c: Context<AppEnv>,
  user: {
    id: number;
    username: string;
    fullName: string;
    role: UserRole;
    tokenVersion: number;
  }
): Promise<string> {
  const secret = getJwtSecret(c.env);
  const db = c.get('db');
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const sid = crypto.randomUUID();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + SESSION_MAX_AGE_SECONDS * 1000).toISOString();

  await db.insert(sessions).values({
    id: sid,
    userId: user.id,
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt,
    revokedAt: null,
  });

  const payload: JwtPayload = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    tv: user.tokenVersion,
    sid,
    exp: nowSec + SESSION_MAX_AGE_SECONDS,
  };

  const token = await sign(payload, secret, 'HS256');
  const cookieName = getSessionCookieName(c.env);
  setCookie(c, cookieName, token, getSessionCookieOptions(c.env, SESSION_MAX_AGE_SECONDS));
  return sid;
}

export async function revokeSessionById(
  db: AppEnv['Variables']['db'],
  sid: string,
  userId: number,
  nowIso: string = new Date().toISOString()
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: nowIso })
    .where(and(eq(sessions.id, sid), eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(
  db: AppEnv['Variables']['db'],
  userId: number,
  nowIso: string = new Date().toISOString()
): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: nowIso })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
