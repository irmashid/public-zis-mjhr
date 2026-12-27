import { Hono } from 'hono';
import { and, desc, eq, sql } from 'drizzle-orm';
import { zakatSettings } from '../../src/db/schema';
import {
  normalizeHijriYear,
  positiveIntIdParamSchema,
  updateSettingsSchema,
} from '../../shared/schemas';
import {
  buildAuditInsert,
  getAuditRequestMeta,
  pickSettingsAuditSnapshot,
} from '../lib/audit';
import { zValidate } from '../lib/validate';
import { authMiddleware, denyDemo, requireSuperadmin } from '../middleware/auth';
import { requireStepUp } from '../middleware/stepUp';
import type { AppEnv } from '../types';

export const settingsRoutes = new Hono<AppEnv>();

settingsRoutes.use('*', authMiddleware, denyDemo);

settingsRoutes.get('/', async (c) => {
  const db = c.get('db');
  const history = await db
    .select()
    .from(zakatSettings)
    .orderBy(desc(zakatSettings.id));

  return c.json({ setting: history[0] ?? null, history });
});

settingsRoutes.put(
  '/',
  requireSuperadmin,
  requireStepUp,
  zValidate('json', updateSettingsSchema),
  async (c) => {
    const data = c.req.valid('json');
    const currentUser = c.get('user');
    const meta = getAuditRequestMeta(c);
    const db = c.get('db');
    const [latest] = await db
      .select()
      .from(zakatSettings)
      .orderBy(desc(zakatSettings.id))
      .limit(1);

    if (latest && normalizeHijriYear(latest.hijriYear) === data.hijriYear) {
      const [updateResults] = await db.batch([
        db
          .update(zakatSettings)
          .set({
            hijriYear: data.hijriYear,
            moneyPerMuzakki: data.moneyPerMuzakki,
            ricePerMuzakki: data.ricePerMuzakki,
            updatedAt: sql`(datetime('now'))`,
          })
          .where(eq(zakatSettings.id, latest.id))
          .returning(),
        buildAuditInsert(db, {
          actorId: currentUser.id,
          actorUsername: currentUser.username,
          actorRole: currentUser.role,
          action: 'settings.update',
          entityType: 'settings',
          entityId: latest.id,
          before: pickSettingsAuditSnapshot(latest),
          after: pickSettingsAuditSnapshot({ id: latest.id, ...data }),
          ...meta,
        }),
      ]);
      return c.json({ setting: updateResults[0] });
    }

    const [createResults] = await db.batch([
      db
        .insert(zakatSettings)
        .values({
          hijriYear: data.hijriYear,
          moneyPerMuzakki: data.moneyPerMuzakki,
          ricePerMuzakki: data.ricePerMuzakki,
        })
        .returning(),
      buildAuditInsert(db, {
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'settings.create',
        entityType: 'settings',
        entityId: sql<string | null>`(SELECT CAST(id AS TEXT) FROM zakat_settings WHERE hijri_year = ${data.hijriYear})`,
        before: latest ? pickSettingsAuditSnapshot(latest) : null,
        after: pickSettingsAuditSnapshot(data),
        ...meta,
      }),
    ]);

    return c.json({ setting: createResults[0] });
  }
);

settingsRoutes.put(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  zValidate('json', updateSettingsSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const data = c.req.valid('json');
    const currentUser = c.get('user');
    const meta = getAuditRequestMeta(c);
    const db = c.get('db');

    const [existing] = await db
      .select()
      .from(zakatSettings)
      .where(eq(zakatSettings.id, id))
      .limit(1);

    if (!existing) return c.json({ error: 'Data pengaturan tidak ditemukan' }, 404);

    const [duplicate] = await db
      .select({ id: zakatSettings.id })
      .from(zakatSettings)
      .where(and(eq(zakatSettings.hijriYear, data.hijriYear), sql`${zakatSettings.id} != ${id}`))
      .limit(1);

    if (duplicate) {
      return c.json({ error: `Pengaturan untuk periode ${data.hijriYear} sudah ada.` }, 409);
    }

    const [updateResults] = await db.batch([
      db
        .update(zakatSettings)
        .set({
          hijriYear: data.hijriYear,
          moneyPerMuzakki: data.moneyPerMuzakki,
          ricePerMuzakki: data.ricePerMuzakki,
          updatedAt: sql`(datetime('now'))`,
        })
        .where(eq(zakatSettings.id, id))
        .returning(),
      buildAuditInsert(db, {
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'settings.update',
        entityType: 'settings',
        entityId: id,
        before: pickSettingsAuditSnapshot(existing),
        after: pickSettingsAuditSnapshot({ id, ...data }),
        ...meta,
      }),
    ]);

    const updated = updateResults[0];
    if (!updated) return c.json({ error: 'Data pengaturan tidak ditemukan' }, 404);
    return c.json({ setting: updated });
  }
);

settingsRoutes.delete(
  '/:id',
  requireSuperadmin,
  requireStepUp,
  zValidate('param', positiveIntIdParamSchema),
  async (c) => {
    const { id } = c.req.valid('param');
    const currentUser = c.get('user');
    const meta = getAuditRequestMeta(c);
    const db = c.get('db');

    const [latest] = await db
      .select({ id: zakatSettings.id })
      .from(zakatSettings)
      .orderBy(desc(zakatSettings.id))
      .limit(1);

    if (!latest) {
      return c.json({ error: 'Data pengaturan tidak ditemukan' }, 404);
    }
    if (latest.id === id) {
      return c.json(
        {
          error:
            'Pengaturan aktif tidak dapat dihapus. Tambahkan periode baru terlebih dahulu jika ingin mengganti periode aktif.',
        },
        400
      );
    }

    const [existing] = await db
      .select()
      .from(zakatSettings)
      .where(eq(zakatSettings.id, id))
      .limit(1);

    if (!existing) return c.json({ error: 'Data pengaturan tidak ditemukan' }, 404);

    const [deleteResults] = await db.batch([
      db
        .delete(zakatSettings)
        .where(eq(zakatSettings.id, id))
        .returning({ id: zakatSettings.id }),
      buildAuditInsert(db, {
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        actorRole: currentUser.role,
        action: 'settings.delete',
        entityType: 'settings',
        entityId: id,
        before: pickSettingsAuditSnapshot(existing),
        after: null,
        ...meta,
      }),
    ]);

    const deleted = deleteResults[0];
    if (!deleted) return c.json({ error: 'Data pengaturan tidak ditemukan' }, 404);
    return c.json({ success: true });
  }
);
