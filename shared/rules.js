// Aturan bisnis yang dipakai bersama oleh server dan browser.
export const INTERVAL_TIMBANG_HARI = 5;
export const BATAS_MORTALITAS_HARIAN_PERSEN = 0.5;

export function hariTimbang(umurHari) {
  return umurHari > 0 && umurHari % INTERVAL_TIMBANG_HARI === 0;
}

export function hariTimbangBerikutnya(umurHari) {
  return (Math.floor(Math.max(umurHari, 0) / INTERVAL_TIMBANG_HARI) + 1) * INTERVAL_TIMBANG_HARI;
}
