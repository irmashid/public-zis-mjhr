// Batas atas disamakan dengan limit hard-cap Web Crypto PBKDF2 di Cloudflare Workers (100.000 iterasi)
// agar nilai iterasi di hash tersimpan yang dimodifikasi tidak memicu DoS CPU atau NotSupportedError.
export const PBKDF2_ITERATIONS = 100000;
export const MAX_PBKDF2_ITERATIONS = 100000;
const EXPECTED_SALT_HEX_LEN = 32; // 16 byte
const EXPECTED_HASH_HEX_LEN = 64; // 32 byte

// Hash dummy berformat valid agar verifikasi PBKDF2 tetap dijalankan saat username tidak ditemukan (mencegah user enumeration via timing).
export const DUMMY_PASSWORD_HASH =
  'pbkdf2:100000:0123456789abcdef0123456789abcdef:0000000000000000000000000000000000000000000000000000000000000000';

// Daftar singkat password umum/lemah untuk penolakan lokal tanpa ketergantungan jaringan eksternal.
const COMMON_WEAK_PASSWORDS = new Set([
  '123456789012',
  '1234567890123',
  'password1234',
  'password12345',
  'password123456',
  'qwerty123456',
  'qwertyuiop12',
  'administrator',
  'administrator123',
  'admin12345678',
  'irmashid12345',
  'masjidhidayah',
  'letmein12345',
  'welcome12345',
  'iloveyou1234',
  '000000000000',
  '111111111111',
  'aaaaaaaaaaaa',
]);

export function checkPasswordStrength(
  password: string,
  context?: { username?: string; fullName?: string }
): string | null {
  const normalized = password.trim().toLowerCase();
  const compactPassword = normalized.replace(/\s+/g, '');
  if (COMMON_WEAK_PASSWORDS.has(normalized)) {
    return 'Password terlalu umum dan mudah ditebak. Gunakan kombinasi yang lebih unik.';
  }
  const username = context?.username?.trim().toLowerCase();
  if (username && username.length >= 3 && normalized.includes(username)) {
    return 'Password tidak boleh sama dengan atau mengandung username.';
  }
  const fullName = context?.fullName?.trim().toLowerCase();
  const compactFullName = fullName?.replace(/\s+/g, '');
  if (
    fullName &&
    fullName.length >= 4 &&
    (normalized.includes(fullName) ||
      (compactFullName && compactFullName.length >= 4 && compactPassword.includes(compactFullName)))
  ) {
    return 'Password tidak boleh mengandung nama lengkap.';
  }
  return null;
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    throw new Error('String hex tidak valid.');
  }
  const buffer = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

export function timingSafeEqualBytes(
  a: Uint8Array<ArrayBuffer>,
  b: Uint8Array<ArrayBuffer>
): boolean {
  if (a.byteLength !== b.byteLength) return false;
  const subtleWithTiming = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (x: BufferSource, y: BufferSource) => boolean;
  };
  if (typeof subtleWithTiming.timingSafeEqual === 'function') {
    return subtleWithTiming.timingSafeEqual(a, b);
  }
  let diff = 0;
  for (let i = 0; i < a.byteLength; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${toHex(salt)}:${toHex(bits)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  if (!/^\d+$/.test(parts[1])) return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations !== PBKDF2_ITERATIONS) {
    return false;
  }
  if (
    parts[2].length !== EXPECTED_SALT_HEX_LEN ||
    parts[3].length !== EXPECTED_HASH_HEX_LEN ||
    !/^[0-9a-f]+$/i.test(parts[2]) ||
    !/^[0-9a-f]+$/i.test(parts[3])
  ) {
    return false;
  }

  const salt = fromHex(parts[2]);
  const expectedBytes = fromHex(parts[3]);

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    key,
    256
  );
  return timingSafeEqualBytes(new Uint8Array(bits), expectedBytes);
}
