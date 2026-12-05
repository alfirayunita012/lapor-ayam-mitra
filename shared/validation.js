import { parseDate } from './date.js';
import { ValidationError } from './errors.js';

const kosong = (value) => value === undefined || value === null || value === '';

export function requireObject(value, label = 'Data') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError(`${label} harus berupa objek JSON`);
  }
  return value;
}

export function optionalObject(value, label) {
  return kosong(value) ? null : requireObject(value, label);
}

export function text(value, label, { required = true, max = 80 } = {}) {
  if (kosong(value)) {
    if (required) throw new ValidationError(`${label} wajib diisi`);
    return '';
  }
  if (typeof value !== 'string') throw new ValidationError(`${label} harus berupa teks`);
  const hasil = value.trim();
  if (required && !hasil) throw new ValidationError(`${label} wajib diisi`);
  if (hasil.length > max) throw new ValidationError(`${label} maksimal ${max} karakter`);
  return hasil;
}

export function integer(value, label, { min = 0, max = 1_000_000 } = {}) {
  if (kosong(value)) throw new ValidationError(`${label} wajib diisi`);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new ValidationError(`${label} harus bilangan bulat ${min}–${max}`);
  }
  return value;
}

export function decimal(value, label, { min = 0, max = 1_000_000, step } = {}) {
  if (kosong(value)) throw new ValidationError(`${label} wajib diisi`);
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new ValidationError(`${label} harus angka ${min}–${max}`);
  }
  if (step && Math.abs(value / step - Math.round(value / step)) > 1e-9) {
    throw new ValidationError(`${label} harus kelipatan ${step}`);
  }
  return value;
}

export function dateValue(value, label) {
  if (kosong(value)) throw new ValidationError(`${label} wajib diisi`);
  if (parseDate(value) === null) throw new ValidationError(`${label} harus tanggal valid (YYYY-MM-DD)`);
  return value;
}
