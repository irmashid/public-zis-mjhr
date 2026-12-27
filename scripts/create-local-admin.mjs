#!/usr/bin/env node
/**
 * Script setup akun admin khusus pengembangan LOKAL (wrangler d1 execute --local).
 * Membaca password dari env LOCAL_ADMIN_PASSWORD atau stdin agar tidak tercatat di shell history
 * dan tidak menyimpan kredensial tetap di repositori.
 */

import { execFileSync } from 'node:child_process';
import { webcrypto } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const PBKDF2_ITERATIONS = 100000;
const MIN_PASSWORD_LENGTH = 12;
const USERNAME = 'administrator';
const FULL_NAME = 'Administrator';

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
    output: process.stdout,
    terminal: false,
  });
  return new Promise((resolve) => {
    rl.once('line', (line) => {
      rl.close();
      resolve(line);
    });
    rl.once('close', () => resolve(''));
  });
}

async function main() {
  if (process.argv.some((arg) => arg.includes('--remote'))) {
    process.stderr.write('Error: Script ini khusus database lokal dan menolak flag --remote.\n');
    process.exit(1);
  }

  let password = process.env.LOCAL_ADMIN_PASSWORD ?? '';
  if (!password) {
    if (process.stdin.isTTY) {
      process.stderr.write(
        `Masukkan password admin lokal lewat LOCAL_ADMIN_PASSWORD atau stdin (minimal ${MIN_PASSWORD_LENGTH} karakter).\n`
      );
      process.exit(1);
    }
    password = await readPasswordFromStdin();
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    process.stderr.write(`Error: Password minimal ${MIN_PASSWORD_LENGTH} karakter.\n`);
    process.exit(1);
  }
  if (password.toLowerCase().includes(USERNAME)) {
    process.stderr.write('Error: Password tidak boleh mengandung username.\n');
    process.exit(1);
  }

  const hash = await hashPassword(password);
  const sqlCommand = `INSERT INTO users (username, password_hash, full_name, role) VALUES ('${USERNAME}', '${hash}', '${FULL_NAME}', 'superadmin') ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash, token_version = token_version + 1;`;

  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const wranglerBin = path.resolve(scriptDir, '..', 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!existsSync(wranglerBin)) {
    process.stderr.write(
      `Error: File wrangler tidak ditemukan di ${wranglerBin}. Jalankan "npm install" terlebih dahulu.\n`
    );
    process.exit(1);
  }

  // Panggil wrangler langsung tanpa shell: true agar argumen SQL aman dari interpolasi shell.
  execFileSync(
    process.execPath,
    [wranglerBin, 'd1', 'execute', 'zis-mjhr-db', '--local', '--command', sqlCommand],
    { stdio: 'inherit' }
  );

  console.log(`Akun lokal '${USERNAME}' berhasil dibuat atau password-nya telah diperbarui.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
