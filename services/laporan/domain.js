import { randomUUID } from 'node:crypto';
import { daysBetween, todayLocal } from '../../shared/date.js';
import { ConflictError, ValidationError } from '../../shared/errors.js';
import { INTERVAL_TIMBANG_HARI, hariTimbang } from '../../shared/rules.js';
import { dateValue, decimal, integer, optionalObject, requireObject, text } from '../../shared/validation.js';

// Creational pattern (Builder): laporan harian disusun langkah demi langkah,
// setiap bagian divalidasi sesuai aturan pemeliharaan ayam.
export class LaporanBuilder {
  #kandang;
  #laporanSebelumnya;
  #hariIni;
  #data = {};

  constructor(kandang, laporanSebelumnya, hariIni = todayLocal()) {
    this.#kandang = kandang;
    this.#laporanSebelumnya = laporanSebelumnya;
    this.#hariIni = hariIni;
  }

  untukTanggal(tanggal) {
    const nilai = dateValue(tanggal, 'Tanggal laporan');
    if (nilai < this.#kandang.tanggalChickIn) throw new ValidationError('Tanggal laporan tidak boleh sebelum tanggal chick-in');
    if (nilai > this.#hariIni) throw new ValidationError('Tanggal laporan tidak boleh di masa depan');
    if (this.#laporanSebelumnya.some((laporan) => laporan.tanggal === nilai)) {
      throw new ConflictError(`Laporan untuk tanggal ${nilai} sudah ada`);
    }
    this.#data.tanggal = nilai;
    this.#data.umurHari = daysBetween(this.#kandang.tanggalChickIn, nilai);
    return this;
  }

  denganPakan(sak) {
    this.#data.pakanSak = decimal(sak, 'Pakan (sak)', { max: 1000, step: 0.5 });
    return this;
  }

  denganKematian(ekor) {
    const totalMati = this.#laporanSebelumnya.reduce((total, laporan) => total + laporan.ayamMati, 0);
    const populasi = this.#kandang.populasiAwal - totalMati;
    const nilai = integer(ekor, 'Jumlah ayam mati');
    if (nilai > populasi) throw new ValidationError(`Jumlah ayam mati melebihi populasi tersisa (${populasi} ekor)`);
    this.#data.ayamMati = nilai;
    this.#data.populasiSebelum = populasi;
    return this;
  }

  denganPenyuntikan(penyuntikan) {
    const data = optionalObject(penyuntikan, 'Data penyuntikan');
    this.#data.penyuntikan = data && { nama: text(data.nama, 'Nama vaksin/obat suntik') };
    return this;
  }

  denganJadwalPenyuntikanBerikutnya(tanggal) {
    this.#pastikanTanggal();
    if (tanggal === undefined || tanggal === null || tanggal === '') {
      this.#data.jadwalPenyuntikanBerikutnya = null;
      return this;
    }
    const nilai = dateValue(tanggal, 'Jadwal penyuntikan berikutnya');
    if (nilai <= this.#data.tanggal) throw new ValidationError('Jadwal penyuntikan berikutnya harus setelah tanggal laporan');
    this.#data.jadwalPenyuntikanBerikutnya = nilai;
    return this;
  }

  denganVitamin(vitamin) {
    const data = optionalObject(vitamin, 'Data vitamin');
    this.#data.vitamin = data && {
      nama: text(data.nama, 'Nama vitamin'),
      dosis: text(data.dosis, 'Dosis vitamin', { required: false, max: 60 }),
    };
    return this;
  }

  denganBobot(gram) {
    this.#pastikanTanggal();
    const umur = this.#data.umurHari;
    const kosong = gram === undefined || gram === null || gram === '';
    if (!hariTimbang(umur)) {
      if (!kosong) {
        throw new ValidationError(`Bobot hanya dicatat setiap ${INTERVAL_TIMBANG_HARI} hari (umur 5, 10, 15, ...). Umur saat ini ${umur} hari.`);
      }
      this.#data.bobotRataGram = null;
      return this;
    }
    if (kosong) throw new ValidationError(`Umur ${umur} hari adalah hari penimbangan: bobot rata-rata wajib diisi`);
    this.#data.bobotRataGram = integer(gram, 'Bobot rata-rata (gram)', { min: 1, max: 10_000 });
    return this;
  }

  denganSekam(karung) {
    this.#data.sekamKarung = integer(karung, 'Sekam terpakai (karung)', { max: 1000 });
    return this;
  }

  denganCatatan(catatan) {
    this.#data.catatan = text(catatan, 'Catatan', { required: false, max: 300 });
    return this;
  }

  build() {
    for (const field of ['tanggal', 'pakanSak', 'ayamMati', 'bobotRataGram', 'sekamKarung']) {
      if (!(field in this.#data)) throw new Error(`LaporanBuilder: ${field} belum diatur`);
    }
    return {
      id: randomUUID(),
      kandangId: this.#kandang.id,
      penyuntikan: null,
      jadwalPenyuntikanBerikutnya: null,
      vitamin: null,
      catatan: '',
      ...this.#data,
      dibuatPada: new Date().toISOString(),
    };
  }

  #pastikanTanggal() {
    if (!this.#data.tanggal) throw new Error('LaporanBuilder: tanggal harus diatur lebih dulu');
  }
}

export function buatLaporan(input, kandang, laporanSebelumnya, hariIni) {
  requireObject(input, 'Data laporan');
  return new LaporanBuilder(kandang, laporanSebelumnya, hariIni)
    .untukTanggal(input.tanggal)
    .denganPakan(input.pakanSak)
    .denganKematian(input.ayamMati)
    .denganPenyuntikan(input.penyuntikan)
    .denganJadwalPenyuntikanBerikutnya(input.jadwalPenyuntikanBerikutnya)
    .denganVitamin(input.vitamin)
    .denganBobot(input.bobotRataGram)
    .denganSekam(input.sekamKarung)
    .denganCatatan(input.catatan)
    .build();
}
