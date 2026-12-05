import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const DEFAULT_DATA_DIR = fileURLToPath(new URL('../data', import.meta.url));

export function dataFile(name) {
  return join(resolve(process.env.DATA_DIR ?? DEFAULT_DATA_DIR), name);
}

// Setiap microservice membuka berkas SQLite miliknya sendiri (database per service).
export function bukaDatabase(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  return db;
}

// BEGIN IMMEDIATE mengunci penulisan sejak awal, sehingga pemeriksaan dan penyimpanan tidak bisa diselip proses lain.
export function transaksi(db, kerja) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const hasil = kerja();
    db.exec('COMMIT');
    return hasil;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const melanggarUnik = (error) => /UNIQUE constraint failed/.test(error?.message ?? '');
