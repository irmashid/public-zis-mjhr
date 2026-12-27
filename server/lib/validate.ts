import { zValidator } from '@hono/zod-validator';
import type { z } from 'zod';

export function zValidate<
  Target extends 'json' | 'query' | 'param',
  Schema extends z.ZodTypeAny,
>(target: Target, schema: Schema) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      const msg = result.error.issues[0]?.message || 'Input tidak valid';
      return c.json({ error: msg }, 400);
    }
  });
}
