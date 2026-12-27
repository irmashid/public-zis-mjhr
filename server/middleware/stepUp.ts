import { createMiddleware } from 'hono/factory';
import { STEP_UP_HEADER, verifyStepUpToken } from '../lib/stepUp';
import type { AppEnv } from '../types';

export const requireStepUp = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Sesi tidak ditemukan. Silakan login kembali.' }, 401);
  }

  const token = c.req.header(STEP_UP_HEADER)?.trim();
  if (!token) {
    return c.json(
      { error: 'Konfirmasi ulang diperlukan.', code: 'STEP_UP_REQUIRED' },
      403
    );
  }

  const valid = await verifyStepUpToken(c.env, token, user);
  if (!valid) {
    return c.json(
      { error: 'Konfirmasi ulang diperlukan.', code: 'STEP_UP_REQUIRED' },
      403
    );
  }

  await next();
});
