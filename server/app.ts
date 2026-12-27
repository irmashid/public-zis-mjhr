import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { applySecurityHeaders } from '../shared/securityHeaders';
import { isUniqueConstraintError } from './lib/errors';
import { dbMiddleware } from './middleware/db';
import { csrfMiddleware } from './middleware/csrf';
import { authRoutes } from './routes/auth';
import { settingsRoutes } from './routes/settings';
import { dashboardRoutes } from './routes/dashboard';
import { transactionRoutes } from './routes/transactions';
import { userRoutes } from './routes/users';
import { publicRoutes } from './routes/public';
import { prayerTimesRoutes } from './routes/prayerTimes';
import { auditLogsRoutes } from './routes/auditLogs';
import type { AppEnv } from './types';

export const app = new Hono<AppEnv>().basePath('/api');

function withSecurityHeaders(res: Response): Response {
  try {
    applySecurityHeaders(res.headers);
    return res;
  } catch {
    const headers = applySecurityHeaders(new Headers(res.headers));
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }
}

app.onError((err, c) => {
  if (err instanceof HTTPException) {
    return withSecurityHeaders(err.getResponse());
  }
  const refId = crypto.randomUUID().slice(0, 8);
  const errName = err instanceof Error ? err.name : 'UnknownError';
  const safeMessage = err instanceof Error ? err.message.slice(0, 200) : 'non-error thrown';
  if (c.env?.APP_ENV === 'development') {
    console.error(`[API Error ref=${refId}]`, { name: errName, message: safeMessage });
  } else {
    console.error(`[API Error ref=${refId}]`, { name: errName });
  }

  if (isUniqueConstraintError(err)) {
    return withSecurityHeaders(
      c.json(
        {
          error:
            'Data sudah terdaftar atau terjadi bentrok. Silakan periksa kembali dan coba lagi.',
        },
        409
      )
    );
  }

  return withSecurityHeaders(
    c.json(
      {
        error: `Terjadi kesalahan pada server. Kode referensi: ${refId}`,
        ref: refId,
      },
      500
    )
  );
});

// Terapkan header keamanan pada semua respons API, termasuk error dan 403 CSRF.
app.use('*', async (c, next) => {
  await next();
  try {
    applySecurityHeaders(c.res.headers);
  } catch {
    c.res = withSecurityHeaders(c.res);
  }
});

// Perlindungan CSRF ketat untuk semua method tidak aman, termasuk request JSON.
app.use('*', csrfMiddleware);

// Siapkan instance Drizzle DB sekali per request untuk semua route API
app.use('*', dbMiddleware);

// Cegah browser/proxy menyimpan data sensitif API privat di cache (perangkat bersama)
app.use('*', async (c, next) => {
  await next();
  const isPublicCacheable =
    c.req.path === '/api/public' ||
    c.req.path.startsWith('/api/public/') ||
    c.req.path === '/api/prayer-times' ||
    c.req.path.startsWith('/api/prayer-times/');
  if (!isPublicCacheable && !c.res.headers.has('Cache-Control')) {
    c.header('Cache-Control', 'no-store');
  }
});

app.route('/auth', authRoutes);
app.route('/settings', settingsRoutes);
app.route('/dashboard', dashboardRoutes);
app.route('/transactions', transactionRoutes);
app.route('/users', userRoutes);
app.route('/public', publicRoutes);
app.route('/prayer-times', prayerTimesRoutes);
app.route('/audit-logs', auditLogsRoutes);
