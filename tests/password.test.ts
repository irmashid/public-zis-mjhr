import { describe, expect, it } from 'vitest';
import {
  checkPasswordStrength,
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
  MAX_PBKDF2_ITERATIONS,
} from '../server/lib/password';

describe('server/lib/password', () => {
  it('melakukan hash dan verifikasi password dengan benar', async () => {
    const hash = await hashPassword('RahasiaKuat#2026');
    expect(hash).toMatch(/^pbkdf2:100000:[0-9a-f]{32}:[0-9a-f]{64}$/);
    expect(await verifyPassword('RahasiaKuat#2026', hash)).toBe(true);
    expect(await verifyPassword('PasswordSalah', hash)).toBe(false);
  });

  it('menghasilkan salt unik pada setiap hash untuk password yang sama', async () => {
    const sample = 'ContohUjiUnik#2026';
    const hashA = await hashPassword(sample);
    const hashB = await hashPassword(sample);
    expect(hashA).not.toBe(hashB);
    expect(await verifyPassword(sample, hashA)).toBe(true);
    expect(await verifyPassword(sample, hashB)).toBe(true);
  });

  it('menolak hash malformed, salt/hash salah panjang, hex ganjil, dan DUMMY_PASSWORD_HASH', async () => {
    expect(await verifyPassword('anything', 'invalid')).toBe(false);
    expect(await verifyPassword('anything', 'pbkdf2:100000:zz:zz')).toBe(false);
    expect(await verifyPassword('anything', DUMMY_PASSWORD_HASH)).toBe(false);
    // Salt terlalu pendek / ganjil
    expect(await verifyPassword('anything', `pbkdf2:100000:${'a'.repeat(30)}:${'0'.repeat(64)}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:100000:${'a'.repeat(31)}:${'0'.repeat(64)}`)).toBe(false);
    // Hash terlalu pendek / ganjil
    expect(await verifyPassword('anything', `pbkdf2:100000:${'a'.repeat(32)}:${'0'.repeat(62)}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:100000:${'a'.repeat(32)}:${'0'.repeat(63)}`)).toBe(false);
  });

  it('menolak jumlah iterasi di luar batas atau tidak sama dengan PBKDF2_ITERATIONS', async () => {
    const saltHex = '0123456789abcdef0123456789abcdef';
    const hashHex = '0'.repeat(64);
    expect(
      await verifyPassword('anything', `pbkdf2:${MAX_PBKDF2_ITERATIONS + 1}:${saltHex}:${hashHex}`)
    ).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:10000:${saltHex}:${hashHex}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:99999999:${saltHex}:${hashHex}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:100000abc:${saltHex}:${hashHex}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:0:${saltHex}:${hashHex}`)).toBe(false);
    expect(await verifyPassword('anything', `pbkdf2:-1000:${saltHex}:${hashHex}`)).toBe(false);
  });

  it('checkPasswordStrength menolak password umum dan password yang mengandung username/nama', () => {
    expect(checkPasswordStrength('password123456')).toBeTruthy();
    expect(checkPasswordStrength('HaloAdminKu#2026', { username: 'admin' })).toBeTruthy();
    expect(checkPasswordStrength('BudiSantoso#2026', { fullName: 'Budi Santoso' })).toBeTruthy();
    expect(checkPasswordStrength('KunciUnik!Zakat2026', { username: 'petugas1', fullName: 'Petugas Satu' })).toBeNull();
  });
});
