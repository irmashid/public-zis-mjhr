import type { Bindings } from '../types';

export const PROD_COOKIE_NAME = '__Host-zis_session';
export const DEV_COOKIE_NAME = 'zis_session';

/**
 * Fail-closed: mode longgar development (cookie tanpa __Host-, tanpa flag Secure,
 * fallback origin request) HANYA aktif bila APP_ENV bernilai 'development' secara eksplisit.
 * Nilai kosong, undefined, salah tulis, atau tidak dikenal diperlakukan sebagai produksi ketat.
 */
export function isProduction(env: Pick<Bindings, 'APP_ENV'> | undefined): boolean {
  return env?.APP_ENV !== 'development';
}

export function getSessionCookieName(env: Pick<Bindings, 'APP_ENV'> | undefined): string {
  return isProduction(env) ? PROD_COOKIE_NAME : DEV_COOKIE_NAME;
}

export function getSessionCookieOptions(
  env: Pick<Bindings, 'APP_ENV'> | undefined,
  maxAge?: number
) {
  const options: {
    httpOnly: true;
    secure: boolean;
    sameSite: 'Lax';
    path: '/';
    maxAge?: number;
  } = {
    httpOnly: true,
    secure: isProduction(env),
    sameSite: 'Lax',
    path: '/',
  };
  if (typeof maxAge === 'number') {
    options.maxAge = maxAge;
  }
  return options;
}

export { getCanonicalOrigin as getPublicOrigin } from '../../shared/publicOrigin';
