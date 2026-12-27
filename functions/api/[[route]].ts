import { app } from '../../server/app';
import type { Bindings } from '../../server/types';

export const onRequest: PagesFunction<Bindings> = (context) => {
  return app.fetch(context.request, context.env);
};
