import type { DrizzleD1Database } from 'drizzle-orm/d1';
import type { UserRole } from '../shared/schemas';

export type Bindings = {
  DB: D1Database;
  JWT_SECRET: string;
  APP_ENV?: string;
  APP_ORIGIN?: string;
};

export type JwtPayload = {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  tv: number;
  sid: string;
  exp: number;
};

export type Variables = {
  user: JwtPayload;
  db: DrizzleD1Database;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: Variables;
};
