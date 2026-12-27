import { LIMITS } from '../../shared/constants';

export const MAX_LOGIN_FAILURES = 5;
export const MAX_IP_LOGIN_FAILURES = 20;
export const MAX_USERNAME_LOGIN_FAILURES = 20;
export const LOGIN_LOCK_MINUTES = 15;
export const LOGIN_ATTEMPT_TTL_HOURS = 24;

export interface AttemptSpec {
  key: string;
  maxFailures: number;
  lockMinutes?: number;
}

export interface AttemptReservationRow {
  attempt_key: string;
  failed_count: number;
  locked_until: string | null;
}

export interface AttemptReservationResult {
  rows: AttemptReservationRow[];
  blocked: boolean;
  /** True hanya pada request yang pertama kali memicu transisi terkunci (failed_count === maxFailures). */
  newlyLocked: boolean;
  lockedUntilMs: number | null;
}

const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const IPV4_REGEX = new RegExp(`^${IPV4_OCTET}(?:\\.${IPV4_OCTET}){3}$`);
const IPV6_REGEX =
  /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$|^(?:[0-9a-fA-F]{1,4}:){1,7}:$|^(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}$|^(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}$|^(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}$|^(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}$|^(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}$|^[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}$|^:(?:(?::[0-9a-fA-F]{1,4}){1,7}|:)$|^::(?:[fF]{4}(?::0{1,4})?:)?(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?:\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

export function normalizeClientIp(raw: string | undefined, isProd: boolean): string | null {
  if (!raw || raw.trim().length === 0) {
    return isProd ? null : 'unknown';
  }
  const trimmed = raw.trim();
  if (trimmed.length > 45) return null;
  // Tolak karakter kontrol atau spasi internal
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code <= 32 || code === 127) return null;
  }
  if (IPV4_REGEX.test(trimmed)) return trimmed;
  if (IPV6_REGEX.test(trimmed)) return trimmed.toLowerCase();
  return null;
}

export function normalizeUsernameKey(username: string): string {
  return username.trim().toLowerCase().slice(0, LIMITS.usernameMaxLength);
}

export function buildLoginAttemptKeys(ip: string, username: string) {
  const usernameKey = normalizeUsernameKey(username);
  return {
    usernameKey,
    userIpKey: `${ip}:${usernameKey}`,
    ipKey: `${ip}:__ip__`,
    globalUserKey: `user:${usernameKey}`,
  };
}

const ATOMIC_RESERVE_SQL = `INSERT INTO login_attempts (attempt_key, failed_count, locked_until, updated_at)
VALUES (?, 1, NULL, ?)
ON CONFLICT(attempt_key) DO UPDATE SET
  failed_count = CASE
    WHEN login_attempts.locked_until IS NOT NULL
      AND julianday(login_attempts.locked_until) <= julianday(?)
      THEN 1
    ELSE login_attempts.failed_count + 1
  END,
  locked_until = CASE
    WHEN login_attempts.locked_until IS NOT NULL
      AND julianday(login_attempts.locked_until) > julianday(?)
      THEN login_attempts.locked_until
    WHEN (
      CASE
        WHEN login_attempts.locked_until IS NOT NULL
          AND julianday(login_attempts.locked_until) <= julianday(?)
          THEN 1
        ELSE login_attempts.failed_count + 1
      END
    ) >= ?
      THEN ?
    ELSE NULL
  END,
  updated_at = ?
RETURNING attempt_key, failed_count, locked_until`;

const ATOMIC_RELEASE_SQL = `UPDATE login_attempts
SET
  failed_count = MAX(failed_count - 1, 0),
  locked_until = CASE
    WHEN MAX(failed_count - 1, 0) < ? THEN NULL
    ELSE locked_until
  END,
  updated_at = ?
WHERE attempt_key = ?`;

const DELETE_ZERO_ATTEMPT_SQL = `DELETE FROM login_attempts WHERE attempt_key = ? AND failed_count <= 0`;

const DELETE_KEY_SQL = `DELETE FROM login_attempts WHERE attempt_key = ?`;

const CLEANUP_STALE_SQL = `DELETE FROM login_attempts
WHERE julianday(updated_at) < julianday(?)
  AND (locked_until IS NULL OR julianday(locked_until) <= julianday(?))`;

/**
 * Mereservasi kuota percobaan secara atomik di D1 (satu batch SQL RETURNING).
 * Dipanggil sebelum verifikasi PBKDF2 agar request paralel tidak dapat melewati
 * batas lockout maupun memicu amplifikasi beban CPU Workers.
 */
export async function reserveAttemptKeys(
  d1: D1Database,
  specs: AttemptSpec[],
  nowMs: number = Date.now()
): Promise<AttemptReservationResult> {
  const nowIso = new Date(nowMs).toISOString();

  const statements = specs.map((spec) => {
    const lockMinutes = spec.lockMinutes ?? LOGIN_LOCK_MINUTES;
    const lockUntilIso = new Date(nowMs + lockMinutes * 60 * 1000).toISOString();
    return d1
      .prepare(ATOMIC_RESERVE_SQL)
      .bind(
        spec.key,
        nowIso,
        nowIso,
        nowIso,
        nowIso,
        spec.maxFailures,
        lockUntilIso,
        nowIso
      );
  });

  const batchResults = await d1.batch<AttemptReservationRow>(statements);
  const rows: AttemptReservationRow[] = [];
  let maxLockedUntilMs: number | null = null;
  let blocked = false;
  let newlyLocked = false;

  for (let i = 0; i < specs.length; i++) {
    const row = batchResults[i]?.results?.[0];
    if (!row) continue;
    rows.push(row);

    const spec = specs[i];
    const rowLockMs = row.locked_until ? Date.parse(row.locked_until) : NaN;
    const isLocked = Number.isFinite(rowLockMs) && rowLockMs > nowMs;
    if (isLocked || row.failed_count >= spec.maxFailures) {
      blocked = true;
      if (row.failed_count === spec.maxFailures) {
        newlyLocked = true;
      }
      if (Number.isFinite(rowLockMs)) {
        maxLockedUntilMs =
          maxLockedUntilMs === null ? rowLockMs : Math.max(maxLockedUntilMs, rowLockMs);
      }
    }
  }

  return { rows, blocked, newlyLocked, lockedUntilMs: maxLockedUntilMs };
}

export async function releaseAttemptKeys(
  d1: D1Database,
  specs: AttemptSpec[],
  deleteKeys: string[] = [],
  nowMs: number = Date.now()
): Promise<void> {
  const nowIso = new Date(nowMs).toISOString();
  const statements: D1PreparedStatement[] = [];

  for (const key of deleteKeys) {
    statements.push(d1.prepare(DELETE_KEY_SQL).bind(key));
  }
  for (const spec of specs) {
    statements.push(d1.prepare(ATOMIC_RELEASE_SQL).bind(spec.maxFailures, nowIso, spec.key));
    statements.push(d1.prepare(DELETE_ZERO_ATTEMPT_SQL).bind(spec.key));
  }

  if (statements.length > 0) {
    await d1.batch(statements);
  }
}

export async function cleanupStaleLoginAttempts(
  d1: D1Database,
  nowMs: number = Date.now()
): Promise<void> {
  const nowIso = new Date(nowMs).toISOString();
  const staleBeforeIso = new Date(
    nowMs - LOGIN_ATTEMPT_TTL_HOURS * 60 * 60 * 1000
  ).toISOString();
  await d1.prepare(CLEANUP_STALE_SQL).bind(staleBeforeIso, nowIso).run();
}

export function getRemainingLockMinutes(lockedUntilMs: number | null, nowMs: number = Date.now()): number {
  if (lockedUntilMs === null) return LOGIN_LOCK_MINUTES;
  return Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 60000));
}
