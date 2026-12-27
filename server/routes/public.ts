import { Hono } from 'hono';
import { publicDashboardQuerySchema } from '../../shared/schemas';
import { zValidate } from '../lib/validate';
import { getDashboardData, resolvePublicHijriYear } from '../services/dashboardService';
import type { AppEnv } from '../types';

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get(
  '/dashboard',
  zValidate('query', publicDashboardQuerySchema),
  async (c) => {
    const { hijriYear, periode, page, pageSize } = c.req.valid('query');
    const requestedYear = hijriYear || periode;
    const db = c.get('db');

    const resolvedYear = await resolvePublicHijriYear(db, requestedYear);
    if (!resolvedYear) {
      return c.json({ error: 'Periode tahun Hijriah tidak ditemukan.' }, 404);
    }

    const result = await getDashboardData(db, {
      requestedYear: resolvedYear,
      page,
      pageSize,
      publicView: true,
    });

    c.header('Cache-Control', 'public, max-age=30, s-maxage=30');
    return c.json(result);
  }
);
