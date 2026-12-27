import type { Context } from 'hono';
import type { SQL } from 'drizzle-orm';
import { auditLogs } from '../../src/db/schema';
import { isProduction } from './env';
import { normalizeClientIp } from './loginRateLimit';
import type { AppEnv } from '../types';

const MAX_USER_AGENT_LENGTH = 512;

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'password_hash',
  'currentpassword',
  'current_password',
  'newpassword',
  'token',
  'steputoken',
  'stepuptoken',
  'cookie',
  'set-cookie',
  'authorization',
  'jwt',
  'secret',
]);

export interface AuditEntry {
  actorId: number | null;
  actorUsername: string;
  actorRole: string;
  action: string;
  entityType?: string | null;
  entityId?: string | number | SQL<string | null> | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
  userAgent?: string | null;
  createdAt?: string;
}

export function getAuditRequestMeta(c: Context<AppEnv>): {
  ip: string | null;
  userAgent: string | null;
} {
  const ip = normalizeClientIp(c.req.header('CF-Connecting-IP'), isProduction(c.env));
  const rawUa = c.req.header('User-Agent');
  const userAgent = rawUa ? rawUa.slice(0, MAX_USER_AGENT_LENGTH) : null;
  return { ip, userAgent };
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) continue;
      out[k] = sanitizeValue(v);
    }
    return out;
  }
  return value;
}

export function serializeAuditSnapshot(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  return JSON.stringify(sanitizeValue(value));
}

export function pickUserAuditSnapshot(user: {
  id: number;
  username: string;
  fullName: string;
  role: string;
  createdAt?: string;
}) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    ...(user.createdAt ? { createdAt: user.createdAt } : {}),
  };
}

export function pickSettingsAuditSnapshot(setting: {
  id?: number;
  hijriYear: string;
  moneyPerMuzakki: number;
  ricePerMuzakki: number;
}) {
  return {
    ...(setting.id !== undefined ? { id: setting.id } : {}),
    hijriYear: setting.hijriYear,
    moneyPerMuzakki: setting.moneyPerMuzakki,
    ricePerMuzakki: setting.ricePerMuzakki,
  };
}

export function buildAuditInsert(db: AppEnv['Variables']['db'], entry: AuditEntry) {
  const entityIdValue =
    entry.entityId === undefined || entry.entityId === null
      ? null
      : typeof entry.entityId === 'object'
        ? entry.entityId
        : String(entry.entityId);

  return db.insert(auditLogs).values({
    actorId: entry.actorId,
    actorUsername: entry.actorUsername.slice(0, 100),
    actorRole: entry.actorRole.slice(0, 32),
    action: entry.action,
    entityType: entry.entityType ?? null,
    entityId: entityIdValue,
    beforeJson: serializeAuditSnapshot(entry.before),
    afterJson: serializeAuditSnapshot(entry.after),
    ip: entry.ip ?? null,
    userAgent: entry.userAgent ? entry.userAgent.slice(0, MAX_USER_AGENT_LENGTH) : null,
    createdAt: entry.createdAt ?? new Date().toISOString(),
  });
}

/**
 * Audit log best-effort KHUSUS event autentikasi (login/logout/locked/step-up failed)
 * agar tidak memutus error path autentikasi. Untuk operasi mutasi data (settings, users),
 * wajib gunakan buildAuditInsert di dalam db.batch([...]) agar atomik.
 */
export async function writeAuditLogSafe(
  db: AppEnv['Variables']['db'],
  entry: AuditEntry
): Promise<void> {
  try {
    await buildAuditInsert(db, entry);
  } catch {
    // Audit log best-effort untuk event autentikasi agar tidak memutus logout/login error path.
  }
}
