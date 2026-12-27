import { sign } from 'hono/jwt';
import type { UserRole } from '../../shared/schemas';

export const TEST_JWT_SECRET = 'test-secret-key-minimal-32-karakter-aman-12345';

export interface MockSessionRow {
  id: string;
  user_id: number;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export function createActiveSessionRow(userId: number, sid = `test-sid-${userId}`): MockSessionRow {
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return {
    id: sid,
    user_id: userId,
    created_at: nowIso,
    last_seen_at: nowIso,
    expires_at: expiresAt,
    revoked_at: null,
  };
}

export function toSessionRawRow(s: MockSessionRow): unknown[] {
  return [s.id, s.user_id, s.last_seen_at, s.expires_at, s.revoked_at];
}

export async function signTestSessionCookie(
  user: {
    id: number;
    username: string;
    fullName: string;
    role: UserRole;
    tv: number;
    sid?: string;
  },
  options?: {
    secret?: string;
    cookieName?: string;
    expOffsetSec?: number;
  }
): Promise<string> {
  const secret = options?.secret ?? TEST_JWT_SECRET;
  const cookieName = options?.cookieName ?? 'zis_session';
  const sid = user.sid === undefined ? `test-sid-${user.id}` : user.sid;
  const token = await sign(
    {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      tv: user.tv,
      sid,
      exp: Math.floor(Date.now() / 1000) + (options?.expOffsetSec ?? 3600),
    },
    secret,
    'HS256'
  );
  return `${cookieName}=${token}`;
}

export async function signTestStepUpToken(
  user: {
    id: number;
    sid?: string;
    tv: number;
  },
  options?: {
    secret?: string;
    purpose?: string;
    expOffsetSec?: number;
  }
): Promise<string> {
  const secret = options?.secret ?? TEST_JWT_SECRET;
  const sid = user.sid === undefined ? `test-sid-${user.id}` : user.sid;
  return sign(
    {
      purpose: options?.purpose ?? 'step_up',
      sub: user.id,
      sid,
      tv: user.tv,
      exp: Math.floor(Date.now() / 1000) + (options?.expOffsetSec ?? 300),
    },
    secret,
    'HS256'
  );
}
