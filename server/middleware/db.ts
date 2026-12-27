import { createMiddleware } from 'hono/factory';
import { drizzle } from 'drizzle-orm/d1';
import type { AppEnv } from '../types';

export const dbMiddleware = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.env?.DB) {
    return c.json({ error: 'Layanan database belum tersedia.' }, 500);
  }
  c.set('db', drizzle(c.env.DB));
  await next();
});
