#!/usr/bin/env node
/**
 * Script pembuat hash password yang kompatibel dengan verifikasi PBKDF2-SHA256
 * di backend Cloudflare Workers (format: pbkdf2:100000:<saltHex>:<hashHex>).
 *
 * Contoh penggunaan:
 *   node scripts/hash-password.mjs "PasswordKuatAnda123!"
 *
 * Atau lewat stdin agar password tidak tercatat di riwayat shell:
 *   node scripts/hash-password.mjs
 */

import { webcrypto } from 'node:crypto';
import readline from 'node:readline';

const PBKDF2_ITERATIONS = 100000;
const MIN_PASSWORD_LENGTH = 12;

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await webcrypto.subtle.deriveBits(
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

async function readPasswordFromStdin() {
  const rl = readline.createInterface({
    input: process.stdin,
    terminal: false,
  });
  return new Promise((resolve) => {
    let settled = false;
    rl.once('line', (line) => {
      settled = true;
      resolve(line);
      rl.close();
    });
    rl.once('close', () => {
      if (!settled) resolve('');
    });
  });
}

async function main() {
  let password = process.argv[2];
  if (password) {
    process.stderr.write(
      'Peringatan: Memberikan password lewat argumen CLI dapat tercatat di riwayat shell. Disarankan lewat stdin.\n'
    );
  }
  if (!password) {
    if (process.stdin.isTTY) {
      process.stderr.write(
        `Penggunaan (disarankan lewat stdin): echo "<password>" | node scripts/hash-password.mjs (minimal ${MIN_PASSWORD_LENGTH} karakter)\n`
      );
      process.exit(1);
    }
    password = await readPasswordFromStdin();
  }

  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    process.stderr.write(`Error: Password minimal ${MIN_PASSWORD_LENGTH} karakter.\n`);
    process.exit(1);
  }

  const hash = await hashPassword(password);
  console.log(hash);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
