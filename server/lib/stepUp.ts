import { sign, verify } from 'hono/jwt';
import { getJwtSecret } from './jwt';
import type { Bindings, JwtPayload } from '../types';

export const STEP_UP_HEADER = 'X-Step-Up-Token';
export const STEP_UP_TTL_SECONDS = 300; // 5 menit

export interface StepUpTokenPayload {
  purpose: 'step_up';
  sub: number;
  sid: string;
  tv: number;
  exp: number;
}

export async function signStepUpToken(
  env: Bindings,
  user: Pick<JwtPayload, 'id' | 'sid' | 'tv'>
): Promise<string> {
  const secret = getJwtSecret(env);
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: StepUpTokenPayload = {
    purpose: 'step_up',
    sub: user.id,
    sid: user.sid,
    tv: user.tv,
    exp: nowSec + STEP_UP_TTL_SECONDS,
  };
  return sign(payload as unknown as Record<string, unknown>, secret, 'HS256');
}

export async function verifyStepUpToken(
  env: Bindings,
  token: string,
  user: Pick<JwtPayload, 'id' | 'sid' | 'tv'>
): Promise<boolean> {
  const secret = getJwtSecret(env);
  let payload: Partial<StepUpTokenPayload>;
  try {
    payload = (await verify(token, secret, 'HS256')) as Partial<StepUpTokenPayload>;
  } catch {
    return false;
  }

  if (payload.purpose !== 'step_up') return false;
  if (payload.sub !== user.id) return false;
  if (!payload.sid || payload.sid !== user.sid) return false;
  if (payload.tv !== user.tv) return false;
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  return true;
}
