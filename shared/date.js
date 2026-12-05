// Dipakai oleh server dan browser, jadi modul ini tidak boleh mengimpor modul Node.js.
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const SATU_HARI_MS = 86_400_000;

export function todayLocal(now = new Date()) {
  const tahun = now.getFullYear();
  const bulan = String(now.getMonth() + 1).padStart(2, '0');
  const hari = String(now.getDate()).padStart(2, '0');
  return `${tahun}-${bulan}-${hari}`;
}

export function parseDate(value) {
  if (typeof value !== 'string' || !POLA_TANGGAL.test(value)) return null;
  const [tahun, bulan, hari] = value.split('-').map(Number);
  const ms = Date.UTC(tahun, bulan - 1, hari);
  const tanggal = new Date(ms);
  const valid = tanggal.getUTCFullYear() === tahun
    && tanggal.getUTCMonth() === bulan - 1
    && tanggal.getUTCDate() === hari;
  return valid ? ms : null;
}

export function daysBetween(from, to) {
  return Math.round((parseDate(to) - parseDate(from)) / SATU_HARI_MS);
}

export function addDays(date, days) {
  return new Date(parseDate(date) + days * SATU_HARI_MS).toISOString().slice(0, 10);
}
