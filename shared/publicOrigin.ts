export interface OriginEnv {
  APP_ENV?: string;
  APP_ORIGIN?: string;
}

const PLACEHOLDER_ORIGIN_MARKER = 'YOUR_PRODUCTION_DOMAIN';

export function getCanonicalOrigin(env: OriginEnv | undefined, requestUrl: string): string {
  // Fail-closed: hanya APP_ENV === 'development' eksplisit yang boleh memakai fallback origin request.
  const isProd = env?.APP_ENV !== 'development';
  const raw = env?.APP_ORIGIN?.trim();

  if (raw) {
    if (isProd && raw.toUpperCase().includes(PLACEHOLDER_ORIGIN_MARKER)) {
      throw new Error('Konfigurasi APP_ORIGIN masih menggunakan placeholder.');
    }
    let parsed: URL;
    try {
      parsed = new URL(raw);
    } catch {
      if (isProd) {
        throw new Error('Konfigurasi APP_ORIGIN tidak valid.');
      }
      return new URL(requestUrl).origin;
    }
    if (isProd && parsed.protocol !== 'https:') {
      throw new Error('APP_ORIGIN di produksi wajib menggunakan HTTPS.');
    }
    return parsed.origin;
  }

  if (isProd) {
    throw new Error('Konfigurasi APP_ORIGIN wajib diisi di produksi.');
  }
  return new URL(requestUrl).origin;
}
