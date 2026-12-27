import { describe, expect, it } from 'vitest';
import {
  DEV_COOKIE_NAME,
  PROD_COOKIE_NAME,
  getSessionCookieName,
  getSessionCookieOptions,
  isProduction,
} from '../server/lib/env';
import { getCanonicalOrigin } from '../shared/publicOrigin';

describe('konfigurasi APP_ENV dan APP_ORIGIN fail-closed', () => {
  it('hanya APP_ENV="development" eksplisit yang mengaktifkan mode longgar development', () => {
    expect(isProduction({ APP_ENV: 'development' })).toBe(false);
    expect(getSessionCookieName({ APP_ENV: 'development' })).toBe(DEV_COOKIE_NAME);
    expect(getSessionCookieOptions({ APP_ENV: 'development' }).secure).toBe(false);

    for (const value of [undefined, '', ' ', 'dev', 'develop', 'prod', 'production', 'staging', 'DEVELOPMENT']) {
      expect(isProduction({ APP_ENV: value }), `APP_ENV=${String(value)}`).toBe(true);
      expect(getSessionCookieName({ APP_ENV: value }), `cookie APP_ENV=${String(value)}`).toBe(
        PROD_COOKIE_NAME
      );
      expect(getSessionCookieOptions({ APP_ENV: value }).secure, `secure APP_ENV=${String(value)}`).toBe(
        true
      );
    }
  });

  it('menolak APP_ORIGIN kosong, placeholder, invalid, dan http:// saat mode bukan development', () => {
    const strictEnvs = [
      { APP_ENV: 'production' },
      { APP_ENV: '' },
      { APP_ENV: 'prod' },
      { APP_ENV: undefined },
    ];

    for (const base of strictEnvs) {
      expect(() => getCanonicalOrigin(base, 'https://zis.example.org')).toThrow(
        /wajib diisi/i
      );
      expect(() =>
        getCanonicalOrigin(
          { ...base, APP_ORIGIN: 'https://YOUR_PRODUCTION_DOMAIN' },
          'https://zis.example.org'
        )
      ).toThrow(/placeholder/i);
      expect(() =>
        getCanonicalOrigin(
          { ...base, APP_ORIGIN: 'http://zis.example.org' },
          'https://zis.example.org'
        )
      ).toThrow(/HTTPS/i);
      expect(() =>
        getCanonicalOrigin({ ...base, APP_ORIGIN: 'bukan-url' }, 'https://zis.example.org')
      ).toThrow(/tidak valid/i);
      expect(
        getCanonicalOrigin(
          { ...base, APP_ORIGIN: 'https://zis.example.org/' },
          'https://other.example.org'
        )
      ).toBe('https://zis.example.org');
    }
  });

  it('mengizinkan fallback origin request dan http:// saat APP_ENV="development"', () => {
    expect(
      getCanonicalOrigin({ APP_ENV: 'development' }, 'http://localhost:5173/ringkasan')
    ).toBe('http://localhost:5173');
    expect(
      getCanonicalOrigin(
        { APP_ENV: 'development', APP_ORIGIN: 'http://localhost:5173/' },
        'http://127.0.0.1:8788'
      )
    ).toBe('http://localhost:5173');
  });
});
