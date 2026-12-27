import { Hono } from 'hono';
import { dashboardQuerySchema } from '../../shared/schemas';
import { zValidate } from '../lib/validate';
import { authMiddleware, denyDemo } from '../middleware/auth';
import { getDashboardData } from '../services/dashboardService';
import type { AppEnv } from '../types';

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get(
  '/',
  authMiddleware,
  denyDemo,
  zValidate('query', dashboardQuerySchema),
  async (c) => {
    const { hijriYear, page, pageSize } = c.req.valid('query');
    const db = c.get('db');
    const result = await getDashboardData(db, {
      requestedYear: hijriYear,
      page,
      pageSize,
      publicView: false,
    });
    return c.json(result);
  }
);
