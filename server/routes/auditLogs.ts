import { Hono } from 'hono';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { auditLogs } from '../../src/db/schema';
import { zValidate } from '../lib/validate';
import { authMiddleware, denyDemo, requireSuperadmin } from '../middleware/auth';
import type { AppEnv } from '../types';

const auditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  action: z.string().trim().max(64).optional(),
  entityType: z.string().trim().max(32).optional(),
  actorId: z.coerce.number().int().positive().optional(),
  from: z.string().trim().max(40).optional(),
  to: z.string().trim().max(40).optional(),
});

export const auditLogsRoutes = new Hono<AppEnv>();

// Append-only: hanya GET untuk superadmin; tidak ada endpoint POST/PUT/PATCH/DELETE.
auditLogsRoutes.use('*', authMiddleware, denyDemo, requireSuperadmin);

auditLogsRoutes.get('/', zValidate('query', auditLogsQuerySchema), async (c) => {
  const { page, pageSize, action, entityType, actorId, from, to } = c.req.valid('query');
  const db = c.get('db');
  const offset = (page - 1) * pageSize;

  const conditions = [];
  if (action) conditions.push(eq(auditLogs.action, action));
  if (entityType) conditions.push(eq(auditLogs.entityType, entityType));
  if (actorId !== undefined) conditions.push(eq(auditLogs.actorId, actorId));
  if (from) conditions.push(gte(auditLogs.createdAt, from));
  if (to) conditions.push(lte(auditLogs.createdAt, to));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [countRow] = await db
    .select({ total: sql<number>`COUNT(*)` })
    .from(auditLogs)
    .where(whereClause);

  const items = await db
    .select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      actorUsername: auditLogs.actorUsername,
      actorRole: auditLogs.actorRole,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      beforeJson: auditLogs.beforeJson,
      afterJson: auditLogs.afterJson,
      ip: auditLogs.ip,
      userAgent: auditLogs.userAgent,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .where(whereClause)
    .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
    .limit(pageSize)
    .offset(offset);

  const total = Number(countRow?.total ?? 0);
  return c.json({
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  });
});
