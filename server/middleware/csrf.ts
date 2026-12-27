import { createMiddleware } from 'hono/factory';
import { getPublicOrigin } from '../lib/env';
import type { AppEnv } from '../types';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function parseOrigin(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'null') return null;
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Middleware CSRF kustom yang memeriksa SEMUA method tidak aman (POST/PUT/PATCH/DELETE)
 * tanpa melihat Content-Type (sehingga request application/json tidak dilewati).
 * Fail-closed: jika Origin dan Sec-Fetch-Site keduanya tidak ada, tolak 403.
 */
export const csrfMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  if (!UNSAFE_METHODS.has(c.req.method.toUpperCase())) {
    await next();
    return;
  }

  let allowedOrigin: string;
  try {
    allowedOrigin = getPublicOrigin(c.env, c.req.url);
  } catch {
    return c.json({ error: 'Konfigurasi origin server tidak valid.' }, 500);
  }

  const originHeader = c.req.header('Origin');
  const secFetchSite = c.req.header('Sec-Fetch-Site')?.trim().toLowerCase();

  if (!originHeader && !secFetchSite) {
    return c.json({ error: 'Permintaan ditolak (verifikasi origin diperlukan).' }, 403);
  }

  if (originHeader !== undefined) {
    const parsedOrigin = parseOrigin(originHeader);
    if (!parsedOrigin || parsedOrigin !== allowedOrigin) {
      return c.json({ error: 'Permintaan lintas situs (CSRF) ditolak.' }, 403);
    }
  }

  if (secFetchSite !== undefined && secFetchSite !== 'same-origin') {
    return c.json({ error: 'Permintaan lintas situs (CSRF) ditolak.' }, 403);
  }

  await next();
});
