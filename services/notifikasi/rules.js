import { parseDate } from '../../shared/date.js';
import { BATAS_MORTALITAS_HARIAN_PERSEN } from '../../shared/rules.js';

const formatPersen = (nilai) => nilai.toLocaleString('id-ID', { maximumFractionDigits: 2 });
const formatTanggal = (tanggal) => new Date(parseDate(tanggal)).toLocaleDateString('id-ID', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

// Behavioral pattern (Strategy): setiap aturan peringatan adalah strategi terpisah.
// Aturan baru cukup ditambahkan ke daftar tanpa mengubah PeringatanEngine (Open/Closed).
export class MortalitasTinggiRule {
  evaluate({ laporan }) {
    if (laporan.populasiSebelum <= 0) return null;
    const persen = (laporan.ayamMati / laporan.populasiSebelum) * 100;
    if (persen < BATAS_MORTALITAS_HARIAN_PERSEN) return null;
    return {
      tingkat: 'bahaya',
      pesan: `Kematian tinggi: ${laporan.ayamMati} ekor (${formatPersen(persen)}%) pada umur ${laporan.umurHari} hari.`,
    };
  }
}

export class PenyuntikanRule {
  evaluate({ laporan }) {
    if (!laporan.penyuntikan) return null;
    return { tingkat: 'info', pesan: `Penyuntikan ${laporan.penyuntikan.nama} diberikan pada umur ${laporan.umurHari} hari.` };
  }
}

export class JadwalPenyuntikanRule {
  evaluate({ laporan }) {
    if (!laporan.jadwalPenyuntikanBerikutnya) return null;
    return { tingkat: 'info', pesan: `Penyuntikan berikutnya dijadwalkan pada ${formatTanggal(laporan.jadwalPenyuntikanBerikutnya)}.` };
  }
}

export class PenimbanganRule {
  evaluate({ laporan }) {
    if (laporan.bobotRataGram === null || laporan.bobotRataGram === undefined) return null;
    return { tingkat: 'info', pesan: `Bobot rata-rata ${laporan.bobotRataGram} gram pada umur ${laporan.umurHari} hari.` };
  }
}

export class PeringatanEngine {
  constructor(rules) {
    this.rules = rules;
  }

  evaluate(event) {
    return this.rules.map((rule) => rule.evaluate(event)).filter(Boolean);
  }
}
